// Package systemmail sends the application's own emails: the address
// confirmation, the notice for an address that already has an account, the
// password reset, and the invitation into a workspace.
//
// No email greets the recipient by name. The name in a sign-up is chosen by
// whoever fills the form, and the message goes to an address that may belong to
// someone else.
package systemmail

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"slices"
	"strings"
	"time"

	"go.laravel.com/mail"

	"app/models"
)

// Queue is the queue every email is delivered from. The worker must consume it.
const Queue = "mail"

// Paths the emails link to. The routes are registered with the same values.
const (
	VerifyEmailPath    = "/email/verify/"
	LoginPath          = "/login"
	ForgotPasswordPath = "/forgot-password"
	InvitationPath     = "/invitations/"
)

// Link lifetimes as the emails state them. The first is enforced by the
// accounts service, the second is fixed by the framework.
const (
	VerificationLifetime  = 24 * time.Hour
	PasswordResetLifetime = 60 * time.Minute
	InvitationLifetime    = 7 * 24 * time.Hour
)

// The whole retry window stays inside the 24 hours for which the provider
// remembers an idempotency key.
const tries = 6

var backoff = []time.Duration{10 * time.Second, time.Minute, 10 * time.Minute, 30 * time.Minute, time.Hour}

// Policy is how often an email is tried, and how long to wait in between. A job
// of a domain's own that sends one keeps to it.
func Policy() (int, []time.Duration) {
	return tries, slices.Clone(backoff)
}

// Sender queues the system emails.
type Sender struct {
	baseURL string
	replyTo string
}

// NewSender returns a sender whose links start at baseURL. An empty replyTo
// leaves replies to the sender address.
func NewSender(baseURL, replyTo string) *Sender {
	return &Sender{baseURL: strings.TrimRight(baseURL, "/"), replyTo: replyTo}
}

// SendEmailVerification asks the user to confirm their address with token.
func (s *Sender) SendEmailVerification(ctx context.Context, to models.User, token string) error {
	return s.queue(ctx, "verify_email", to, VerificationEmail{
		URL:     s.baseURL + VerifyEmailPath + url.PathEscape(token),
		ReplyTo: s.replyTo,
	})
}

// SendAccountExists tells the owner of an address that someone tried to sign up
// with it again.
func (s *Sender) SendAccountExists(ctx context.Context, to models.User) error {
	return s.queue(ctx, "account_exists", to, AccountExistsEmail{
		LoginURL:          s.baseURL + LoginPath,
		ForgotPasswordURL: s.baseURL + ForgotPasswordPath,
		ReplyTo:           s.replyTo,
	})
}

// SendPasswordReset sends the reset link the framework generated.
func (s *Sender) SendPasswordReset(ctx context.Context, to models.User, resetURL string) error {
	return s.queue(ctx, "password_reset", to, PasswordResetEmail{URL: resetURL, ReplyTo: s.replyTo})
}

// Invitation builds the email that invites someone into a workspace. It is sent
// by a job of the invitations, which records what happened.
func (s *Sender) Invitation(token string) InvitationEmail {
	return InvitationEmail{URL: s.baseURL + InvitationPath + url.PathEscape(token), ReplyTo: s.replyTo}
}

func (s *Sender) queue(ctx context.Context, kind string, to models.User, email mail.Mailable) error {
	err := mail.To(mail.Addr(to.Email)).
		OnQueue(Queue).
		Tries(tries).
		Backoff(backoff...).
		Queue(ctx, email)
	if err != nil {
		return fmt.Errorf("queue %s email: %w", kind, err)
	}
	slog.InfoContext(ctx, "system email queued", "email", kind, "user_id", to.ID)

	return nil
}
