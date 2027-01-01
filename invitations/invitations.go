// Package invitations brings people into a workspace: it records who was asked,
// emails them a link, and turns an accepted link into a membership.
package invitations

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"go.laravel.com/crypt"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/accounts"
	"app/audit"
	"app/models"
	"app/systemmail"
	"app/workspaces"
)

// MaxPeople is how many people a workspace's owner can have, invited or joined.
// Plans will decide this; until then it is the same for everyone. The client
// states the same number in features/team/schemas.ts.
const MaxPeople = 15

var (
	// ErrFull reports a team that would pass [MaxPeople].
	ErrFull = errors.New("the team is full")
	// ErrOwnEmail reports someone inviting their own address.
	ErrOwnEmail = errors.New("that is the own address of who invites")
	// ErrRepeated reports an address already invited to, or in, the workspace.
	ErrRepeated = errors.New("that address is already in the team")
)

// RefusedError says which of the people could not be invited.
type RefusedError struct {
	// Index is the person's position in the list given.
	Index  int
	Reason error
}

func (e *RefusedError) Error() string { return e.Reason.Error() }

// Unwrap returns the reason.
func (e *RefusedError) Unwrap() error { return e.Reason }

// Mailer builds the invitation's email, with its link.
type Mailer interface {
	Invitation(token string) systemmail.InvitationEmail
}

// Service invites people.
type Service struct {
	mailer Mailer
}

// NewService returns a service whose links mailer builds.
func NewService(mailer Mailer) *Service {
	return &Service{mailer: mailer}
}

// Person is someone to invite, or what an invitation says of them.
type Person struct {
	Email string
	Name  string
	// Role is administrator or operator.
	Role models.Role
	// Position is ignored for an administrator.
	Position string
	// Responsibilities may be empty.
	Responsibilities string
}

// Invite records the invitations and queues their emails, in a transaction of
// its own or the caller's. The emails leave after the commit. Inviting someone to
// a role that is not the inviter's to give is [workspaces.ErrForbidden].
func (s *Service) Invite(ctx context.Context, by workspaces.Membership, people []Person, origin audit.Origin) error {
	if len(people) == 0 {
		return nil
	}
	for _, person := range people {
		if !slices.Contains(by.Manageable(), person.Role) {
			return workspaces.ErrForbidden
		}
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		// Holds the workspace, so that two requests cannot both pass the count.
		if _, err := model.Query[models.Workspace]().Where("id", "=", by.WorkspaceID).LockForUpdate().First(ctx); err != nil {
			return fmt.Errorf("lock workspace: %w", err)
		}
		taken, err := addresses(ctx, by.WorkspaceID)
		if err != nil {
			return err
		}
		// The owner takes no place.
		if len(taken)-1+len(people) > MaxPeople {
			return ErrFull
		}
		inviter, err := model.Find[models.User](ctx, by.UserID)
		if err != nil {
			return fmt.Errorf("find inviter: %w", err)
		}

		for index, person := range people {
			switch {
			case person.Email == inviter.Email:
				return &RefusedError{Index: index, Reason: ErrOwnEmail}
			case slices.Contains(taken, person.Email):
				return &RefusedError{Index: index, Reason: ErrRepeated}
			}
			taken = append(taken, person.Email)

			if err := s.create(ctx, by, person, origin); err != nil {
				return err
			}
		}

		return nil
	})
}

// addresses returns those of everyone in the workspace, its owner included, and of
// those invited.
func addresses(ctx context.Context, workspaceID int64) ([]string, error) {
	members, err := workspaces.Members(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	pending, err := Pending(ctx, workspaceID)
	if err != nil {
		return nil, err
	}

	taken := make([]string, 0, len(members)+len(pending))
	for _, member := range members {
		taken = append(taken, member.Email)
	}
	for _, invitation := range pending {
		taken = append(taken, invitation.Email)
	}

	return taken, nil
}

func (s *Service) create(ctx context.Context, by workspaces.Membership, person Person, origin audit.Origin) error {
	// Someone who left an accepted invitation behind may be invited again.
	_, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", by.WorkspaceID).
		Where("email", "=", person.Email).
		WhereNotNull("accepted_at").
		Delete(ctx)
	if err != nil {
		return fmt.Errorf("drop a spent invitation: %w", err)
	}

	token := accounts.NewToken()
	invitation := models.WorkspaceInvitation{
		WorkspaceID:      by.WorkspaceID,
		Email:            person.Email,
		Name:             person.Name,
		Position:         positionToKeep(person),
		Responsibilities: optional(person.Responsibilities),
		Role:             person.Role,
		InvitedByUserID:  by.UserID,
		TokenHash:        accounts.HashToken(token),
		DeliveryID:       accounts.NewToken(),
		ExpiresAt:        date.Now(ctx).Add(systemmail.InvitationLifetime),
	}
	if err := model.Create(ctx, &invitation); err != nil {
		return fmt.Errorf("create invitation: %w", err)
	}

	email := s.mailer.Invitation(token)
	// The queue keeps the payload as it is, so the link travels encrypted.
	link, err := crypt.EncryptString(ctx, email.URL)
	if err != nil {
		return fmt.Errorf("seal the invitation link: %w", err)
	}
	// Waits for the commit.
	_, err = queue.Dispatch(ctx, Send{
		WorkspaceID: by.WorkspaceID, InvitationID: invitation.ID, Link: link, ReplyTo: email.ReplyTo,
	})
	if err != nil {
		return fmt.Errorf("queue the invitation: %w", err)
	}

	return audit.Record(ctx, audit.Event{
		Action: audit.InvitationCreated, Result: models.AuditSuccess,
		ActorUserID: by.UserID, WorkspaceID: by.WorkspaceID, Origin: origin,
	})
}

// positionToKeep leaves out an administrator's, which follows from the role.
func positionToKeep(person Person) string {
	if person.Role.Manages() {
		return ""
	}

	return person.Position
}

// Pending returns the invitations not accepted yet, oldest first.
func Pending(ctx context.Context, workspaceID int64) ([]models.WorkspaceInvitation, error) {
	pending, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", workspaceID).
		WhereNull("accepted_at").
		OrderBy("created_at").
		OrderBy("id").
		Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list invitations: %w", err)
	}

	return pending, nil
}

// Delivery is how the emails of a workspace's invitations are doing.
type Delivery struct {
	Total int `json:"total"`
	Sent  int `json:"sent"`
	// Failed holds the addresses nothing more will be tried for.
	Failed []string `json:"failed"`
}

// DeliveryOf counts the workspace's invitations by what happened to their email.
func DeliveryOf(ctx context.Context, workspaceID int64) (Delivery, error) {
	all, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", workspaceID).
		OrderBy("id").
		Get(ctx)
	if err != nil {
		return Delivery{}, fmt.Errorf("list invitations: %w", err)
	}

	delivery := Delivery{Total: len(all), Failed: []string{}}
	for _, invitation := range all {
		switch {
		case invitation.SentAt != nil || invitation.AcceptedAt != nil:
			delivery.Sent++
		case invitation.FailedAt != nil:
			delivery.Failed = append(delivery.Failed, invitation.Email)
		}
	}

	return delivery, nil
}

// Update changes what a pending invitation says of the person, and the role it
// gives them.
func Update(
	ctx context.Context, by workspaces.Membership, invitationID int64, person Person, origin audit.Origin,
) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		if !slices.Contains(by.Manageable(), person.Role) {
			return workspaces.ErrForbidden
		}
		updated, err := within(by, invitationID).Update(ctx, db.Values{
			"name": person.Name, "role": person.Role, "position": positionToKeep(person),
			"responsibilities": optional(person.Responsibilities),
		})
		if err != nil {
			return fmt.Errorf("update invitation: %w", err)
		}

		return recorded(ctx, by, updated, audit.InvitationUpdated, origin)
	})
}

// Revoke ends a pending invitation: its link stops working.
func Revoke(ctx context.Context, by workspaces.Membership, invitationID int64, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		deleted, err := within(by, invitationID).Delete(ctx)
		if err != nil {
			return fmt.Errorf("revoke invitation: %w", err)
		}

		return recorded(ctx, by, deleted, audit.InvitationRevoked, origin)
	})
}

// within finds a pending invitation the actor has a say over.
func within(by workspaces.Membership, invitationID int64) *model.Builder[models.WorkspaceInvitation] {
	return model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", by.WorkspaceID).
		Where("id", "=", invitationID).
		WhereIn("role", by.Manageable()).
		WhereNull("accepted_at")
}

// recorded adds what was done to the audit trail, or reports that there was no
// such invitation.
func recorded(ctx context.Context, by workspaces.Membership, changed int64, action string, origin audit.Origin) error {
	if changed == 0 {
		return workspaces.ErrNotFound
	}

	return audit.Record(ctx, audit.Event{
		Action: action, Result: models.AuditSuccess,
		ActorUserID: by.UserID, WorkspaceID: by.WorkspaceID, Origin: origin,
	})
}

func optional(value string) *string {
	if value == "" {
		return nil
	}

	return &value
}
