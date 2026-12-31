package invitations

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"go.laravel.com/crypt"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/mail"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/models"
	"app/systemmail"
	"app/workspaces"
)

// Send delivers one invitation's email, and records what happened to it. It is
// safe to run twice: a sent invitation is left alone, and every try reuses the
// invitation's idempotency key, so the provider sends it once.
type Send struct {
	WorkspaceID  int64 `json:"workspace_id"`
	InvitationID int64 `json:"invitation_id"`
	// Link is encrypted.
	Link    string `json:"link"`
	ReplyTo string `json:"reply_to"`
}

// JobOptions implements the job's queue and retry policy, which are those of
// every system email.
func (Send) JobOptions() queue.Options {
	tries, backoff := systemmail.Policy()

	return queue.Options{Queue: systemmail.Queue, Tries: tries, Backoff: backoff}
}

// Handle sends the email.
func (j Send) Handle(ctx context.Context) error {
	invitation, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", j.WorkspaceID).
		Where("id", "=", j.InvitationID).
		First(ctx)
	if db.IsNotFound(err) {
		// Revoked while waiting.
		return nil
	}
	if err != nil {
		return fmt.Errorf("find invitation: %w", err)
	}
	if invitation.SentAt != nil || invitation.AcceptedAt != nil {
		return nil
	}

	link, err := crypt.DecryptString(ctx, j.Link)
	if err != nil {
		return queue.Fail(fmt.Errorf("open the invitation link: %w", err))
	}
	workspace, err := workspaces.Get(ctx, invitation.WorkspaceID)
	if err != nil {
		return err
	}
	inviter, err := model.Find[models.User](ctx, invitation.InvitedByUserID)
	if err != nil {
		return fmt.Errorf("find inviter: %w", err)
	}

	mailer := mail.To(mail.Addr(invitation.Email))
	email, err := mailer.Render(ctx, systemmail.InvitationEmail{
		URL: link, ReplyTo: j.ReplyTo, Workspace: workspace.Name, Inviter: inviter.Name,
	})
	if err != nil {
		return fmt.Errorf("render the invitation: %w", err)
	}
	email.ID = invitation.DeliveryID
	if err := mailer.SendEmail(ctx, email); err != nil {
		var permanent interface{ Permanent() bool }
		if errors.As(err, &permanent) && permanent.Permanent() {
			return queue.Fail(err)
		}

		return fmt.Errorf("send the invitation: %w", err)
	}

	_, err = model.Query[models.WorkspaceInvitation]().Where("id", "=", invitation.ID).
		Update(ctx, db.Values{"sent_at": date.Now(ctx), "failed_at": nil})
	if err != nil {
		// The email left. A retry reuses the key, so it is not delivered twice.
		return fmt.Errorf("record the delivery: %w", err)
	}
	slog.InfoContext(ctx, "invitation sent", "workspace_id", j.WorkspaceID, "invitation_id", invitation.ID)
	workspaces.NotifySetup(ctx, j.WorkspaceID)

	return nil
}

// Failed marks the invitation once nothing more will be tried. The cause is not
// logged: a provider's message may repeat the address.
func (j Send) Failed(ctx context.Context, _ error) error {
	slog.ErrorContext(ctx, "invitation not delivered", "workspace_id", j.WorkspaceID, "invitation_id", j.InvitationID)

	_, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", j.WorkspaceID).
		Where("id", "=", j.InvitationID).
		WhereNull("sent_at").
		Update(ctx, db.Values{"failed_at": date.Now(ctx)})
	if err != nil {
		return fmt.Errorf("mark the invitation as failed: %w", err)
	}
	workspaces.NotifySetup(ctx, j.WorkspaceID)

	return nil
}
