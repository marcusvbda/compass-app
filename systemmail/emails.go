package systemmail

import (
	"context"
	"strconv"

	"go.laravel.com/config"
	"go.laravel.com/lang"
	"go.laravel.com/mail"
)

// VerificationEmail asks a new account to confirm its address.
type VerificationEmail struct {
	URL     string
	ReplyTo string
}

// Build implements [mail.Mailable].
func (e VerificationEmail) Build(ctx context.Context) mail.Message {
	return message(ctx, "mails.verify-email", "mail.verify_email.subject", e.ReplyTo, map[string]any{
		"URL":   e.URL,
		"Hours": strconv.Itoa(int(VerificationLifetime.Hours())),
	})
}

// AccountExistsEmail answers a sign-up with an address already registered.
type AccountExistsEmail struct {
	LoginURL          string
	ForgotPasswordURL string
	ReplyTo           string
}

// Build implements [mail.Mailable].
func (e AccountExistsEmail) Build(ctx context.Context) mail.Message {
	return message(ctx, "mails.account-exists", "mail.account_exists.subject", e.ReplyTo, map[string]any{
		"URL":               e.LoginURL,
		"ForgotPasswordURL": e.ForgotPasswordURL,
	})
}

// PasswordResetEmail carries the link that chooses a new password.
type PasswordResetEmail struct {
	URL     string
	ReplyTo string
}

// Build implements [mail.Mailable].
func (e PasswordResetEmail) Build(ctx context.Context) mail.Message {
	return message(ctx, "mails.reset-password", "mail.reset_password.subject", e.ReplyTo, map[string]any{
		"URL":     e.URL,
		"Minutes": strconv.Itoa(int(PasswordResetLifetime.Minutes())),
	})
}

// InvitationEmail asks someone to join a workspace. The workspace and who
// invites are typed by users: they are in the body, which is escaped, and never
// in the subject.
type InvitationEmail struct {
	URL       string
	ReplyTo   string
	Workspace string
	Inviter   string
}

// Build implements [mail.Mailable].
func (e InvitationEmail) Build(ctx context.Context) mail.Message {
	return message(ctx, "mails.invitation", "mail.invitation.subject", e.ReplyTo, map[string]any{
		"URL":       e.URL,
		"Workspace": e.Workspace,
		"Inviter":   e.Inviter,
		"Days":      strconv.Itoa(int(InvitationLifetime.Hours() / 24)),
	})
}

func message(ctx context.Context, view, subject, replyTo string, data map[string]any) mail.Message {
	built := mail.Message{
		Subject: lang.Get(ctx, subject, "app", config.From(ctx).App.Name),
		View:    view,
		Data:    data,
	}
	if replyTo != "" {
		built.ReplyTo = []mail.Address{mail.Addr(replyTo)}
	}

	return built
}
