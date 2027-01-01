package invitations

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/accounts"
	"app/audit"
	"app/models"
	"app/workspaces"
)

// State is what a link can do for whoever opened it.
type State string

const (
	// StateRegister asks for a name and a password, and creates the account.
	StateRegister State = "register"
	// StateLogin asks the owner of an existing account to sign in first.
	StateLogin State = "login"
	// StateAccept only needs a confirmation from the signed-in person.
	StateAccept State = "accept"
	// StateOtherAccount reports someone signed in with another address.
	StateOtherAccount State = "other_account"
	// StateMember reports someone who is already in this workspace.
	StateMember  State = "member"
	StateExpired State = "expired"
	StateUsed    State = "used"
	StateInvalid State = "invalid"
)

// Offer is an invitation as its link shows it. All but the state is empty when
// the link no longer works.
type Offer struct {
	State     State  `json:"state"`
	Workspace string `json:"workspace"`
	Inviter   string `json:"inviter"`
	Email     string `json:"email"`
	Name      string `json:"name"`
}

// Inspect reports what the link can do for viewer, who is nil when nobody is
// signed in. It changes nothing, so a mail scanner that opens it spends nothing.
func Inspect(ctx context.Context, token string, viewer *models.User) (Offer, error) {
	invitation, state, err := find(ctx, token, false)
	if err != nil || state != "" {
		return Offer{State: state}, err
	}
	state, err = stateFor(ctx, invitation, viewer)
	if err != nil {
		return Offer{}, err
	}

	workspace, err := workspaces.Get(ctx, invitation.WorkspaceID)
	if err != nil {
		return Offer{}, err
	}
	inviter, err := model.Find[models.User](ctx, invitation.InvitedByUserID)
	if err != nil {
		return Offer{}, fmt.Errorf("find inviter: %w", err)
	}

	return Offer{
		State: state, Workspace: workspace.Name, Inviter: inviter.Name,
		Email: invitation.Email, Name: invitation.Name,
	}, nil
}

// find returns the invitation of a link that still works, or why it does not.
func find(ctx context.Context, token string, lock bool) (models.WorkspaceInvitation, State, error) {
	query := model.Query[models.WorkspaceInvitation]().Where("token_hash", "=", accounts.HashToken(token))
	if lock {
		query = query.LockForUpdate()
	}
	invitation, err := query.First(ctx)
	switch {
	case db.IsNotFound(err):
		return invitation, StateInvalid, nil
	case err != nil:
		return invitation, "", fmt.Errorf("find invitation: %w", err)
	case invitation.AcceptedAt != nil:
		return invitation, StateUsed, nil
	case !date.Now(ctx).Before(invitation.ExpiresAt):
		return invitation, StateExpired, nil
	}

	return invitation, "", nil
}

func stateFor(ctx context.Context, invitation models.WorkspaceInvitation, viewer *models.User) (State, error) {
	if viewer != nil {
		if viewer.Email != invitation.Email {
			return StateOtherAccount, nil
		}
		member, err := workspaces.Belongs(ctx, viewer.ID, invitation.WorkspaceID)
		if err != nil {
			return "", err
		}
		if member {
			return StateMember, nil
		}

		return StateAccept, nil
	}

	account, err := model.Query[models.User]().Where("email", "=", invitation.Email).First(ctx)
	switch {
	case db.IsNotFound(err):
		return StateRegister, nil
	case err != nil:
		return "", fmt.Errorf("find account: %w", err)
	case account.EmailVerifiedAt == nil:
		return StateRegister, nil
	}

	return StateLogin, nil
}

// Acceptance is what the person chose. Name and Password are only for someone
// without a confirmed account.
type Acceptance struct {
	Token    string
	Name     string
	Password string
}

// Accepted is who joined which workspace.
type Accepted struct {
	User        models.User
	WorkspaceID int64
}

// UnacceptableError says why a link could not be accepted.
type UnacceptableError struct{ State State }

func (e *UnacceptableError) Error() string {
	return "the invitation cannot be accepted: " + string(e.State)
}

// Accept spends the link and makes its person a member. The account, its
// confirmation, the membership, and the spent invitation are saved together, so
// an invitation never leaves an account without its workspace.
func Accept(ctx context.Context, acceptance Acceptance, viewer *models.User, origin audit.Origin) (Accepted, error) {
	accepted, err := accept(ctx, acceptance, viewer, origin)
	if db.IsUniqueViolation(err) {
		// Another request committed first: it says which of the two it was.
		accepted, err = accept(ctx, acceptance, viewer, origin)
	}
	if err == nil {
		workspaces.NotifySetup(ctx, accepted.WorkspaceID)
	}

	return accepted, err
}

func accept(ctx context.Context, acceptance Acceptance, viewer *models.User, origin audit.Origin) (Accepted, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (Accepted, error) {
		invitation, state, err := find(ctx, acceptance.Token, true)
		if err != nil {
			return Accepted{}, err
		}
		if state != "" {
			return Accepted{}, &UnacceptableError{State: state}
		}

		var user models.User
		if viewer != nil {
			user = *viewer
		} else {
			claim := accounts.SignUp{Name: acceptance.Name, Email: invitation.Email, Password: acceptance.Password}
			user, err = accounts.ClaimAccount(ctx, claim, origin)
			if errors.Is(err, accounts.ErrAccountExists) {
				return Accepted{}, &UnacceptableError{State: StateLogin}
			}
			if err != nil {
				return Accepted{}, err
			}
		}

		if err := workspaces.Lock(ctx, user.ID); err != nil {
			return Accepted{}, err
		}
		if viewer != nil {
			state, err = stateFor(ctx, invitation, viewer)
			if err != nil {
				return Accepted{}, err
			}
			if state != StateAccept {
				return Accepted{}, &UnacceptableError{State: state}
			}
		}

		now := date.Now(ctx)
		if user.EmailVerifiedAt == nil {
			// The link reached the address, which is what confirmation proves.
			_, err := model.Query[models.User]().Where("id", "=", user.ID).Update(ctx, db.Values{"email_verified_at": now})
			if err != nil {
				return Accepted{}, fmt.Errorf("confirm account: %w", err)
			}
			user.EmailVerifiedAt = &now
		}

		member := models.WorkspaceMember{
			WorkspaceID: invitation.WorkspaceID, UserID: user.ID, Role: invitation.Role,
			Position: optional(invitation.Position), Responsibilities: invitation.Responsibilities,
			ParticipatesInOperation: true,
		}
		if err := model.Create(ctx, &member); err != nil {
			return Accepted{}, fmt.Errorf("add member: %w", err)
		}
		_, err = model.Query[models.WorkspaceInvitation]().Where("id", "=", invitation.ID).
			Update(ctx, db.Values{"accepted_at": now})
		if err != nil {
			return Accepted{}, fmt.Errorf("spend invitation: %w", err)
		}
		err = audit.Record(ctx, audit.Event{
			Action: audit.InvitationAccepted, Result: models.AuditSuccess,
			ActorUserID: user.ID, WorkspaceID: invitation.WorkspaceID, Origin: origin,
		})
		if err != nil {
			return Accepted{}, err
		}

		return Accepted{User: user, WorkspaceID: invitation.WorkspaceID}, nil
	})
}
