// Package accounts holds the rules of sign-up, address confirmation, and what
// follows a sign-in or a password reset.
package accounts

import (
	"context"
	"errors"
	"fmt"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
	"app/systemmail"
)

// ResendCooldown is the shortest time between two confirmation emails to the
// same account.
const ResendCooldown = time.Minute

// Mailer sends the emails an account needs.
type Mailer interface {
	SendEmailVerification(ctx context.Context, to models.User, token string) error
	SendAccountExists(ctx context.Context, to models.User) error
}

// Settings holds what an environment decides about accounts.
type Settings struct {
	// SignUpOpen lets anyone create an account. It is closed unless turned on.
	SignUpOpen bool
}

// ErrSignUpClosed refuses a sign-up while public registration is off.
var ErrSignUpClosed = errors.New("public sign-up is closed")

// Service applies the account rules.
type Service struct {
	mailer   Mailer
	settings Settings
}

// NewService returns a service that sends through mailer.
func NewService(mailer Mailer, settings Settings) *Service {
	return &Service{mailer: mailer, settings: settings}
}

// SignUpOpen reports whether anyone may create an account.
func (s *Service) SignUpOpen() bool {
	return s.settings.SignUpOpen
}

// SignUp is a new account as typed in the form, already validated.
type SignUp struct {
	Name     string
	Email    string
	Password string
}

// Register creates an unconfirmed account and emails its confirmation link.
//
// For an address that already has an account it succeeds in the same way, so
// the answer never reveals which addresses exist. An unconfirmed account keeps
// its name and password, so a second person cannot replace them before the
// owner confirms.
func (s *Service) Register(ctx context.Context, signUp SignUp, origin audit.Origin) error {
	if !s.settings.SignUpOpen {
		return ErrSignUpClosed
	}

	// Hashed in every case, so the time taken does not depend on the account.
	password, err := hash.Make(ctx, signUp.Password)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}

	err = s.register(ctx, signUp, password, origin)
	if db.IsUniqueViolation(err) {
		// Another sign-up with the same address committed first, so this one
		// now finds the account.
		err = s.register(ctx, signUp, password, origin)
	}

	return err
}

func (s *Service) register(ctx context.Context, signUp SignUp, password string, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		user, found, err := lockByEmail(ctx, signUp.Email)
		if err != nil {
			return err
		}
		if found {
			if user.EmailVerifiedAt != nil {
				return s.mailer.SendAccountExists(ctx, user)
			}

			return s.sendVerification(ctx, user)
		}

		user = models.User{Name: signUp.Name, Email: signUp.Email, Password: password}
		if err := model.Create(ctx, &user); err != nil {
			return fmt.Errorf("create account: %w", err)
		}
		err = audit.Record(ctx, audit.Event{
			Action: audit.AccountRegistered, Result: models.AuditSuccess, ActorUserID: user.ID, Origin: origin,
		})
		if err != nil {
			return err
		}

		return s.sendVerification(ctx, user)
	})
}

// ResendVerification emails a new confirmation link to an unconfirmed account.
// It does nothing, and succeeds, for any other address.
func (s *Service) ResendVerification(ctx context.Context, email string) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		user, found, err := lockByEmail(ctx, email)
		if err != nil || !found || user.EmailVerifiedAt != nil {
			return err
		}

		return s.sendVerification(ctx, user)
	})
}

// sendVerification replaces the account's link and emails it, unless the last
// one is younger than the cooldown. The caller holds the user's row lock.
func (s *Service) sendVerification(ctx context.Context, user models.User) error {
	now := date.Now(ctx)

	last, err := model.Query[models.EmailVerificationToken]().Where("user_id", "=", user.ID).First(ctx)
	switch {
	case err == nil && last.ConsumedAt == nil && now.Sub(last.IssuedAt) < ResendCooldown:
		return nil
	case err != nil && !db.IsNotFound(err):
		return fmt.Errorf("find confirmation link: %w", err)
	}

	if _, err := model.Query[models.EmailVerificationToken]().Where("user_id", "=", user.ID).Delete(ctx); err != nil {
		return fmt.Errorf("replace confirmation link: %w", err)
	}

	token := newToken()
	err = model.Create(ctx, &models.EmailVerificationToken{
		UserID:    user.ID,
		TokenHash: hashToken(token),
		Email:     user.Email,
		IssuedAt:  now,
		ExpiresAt: now.Add(systemmail.VerificationLifetime),
	})
	if err != nil {
		return fmt.Errorf("store confirmation link: %w", err)
	}

	return s.mailer.SendEmailVerification(ctx, user, token)
}

// LinkState is what a confirmation link can still do.
type LinkState string

const (
	LinkValid     LinkState = "valid"
	LinkConfirmed LinkState = "confirmed"
	LinkExpired   LinkState = "expired"
	LinkInvalid   LinkState = "invalid"
)

// InspectLink reports the state of a confirmation link. It changes nothing, so
// a mail scanner that opens the link spends nothing.
func (s *Service) InspectLink(ctx context.Context, token string) (LinkState, error) {
	_, _, state, err := inspect(ctx, token)

	return state, err
}

// ConfirmEmail spends a valid link and confirms its account. It reports
// LinkConfirmed both when it confirms and when the account already was.
func (s *Service) ConfirmEmail(ctx context.Context, token string, origin audit.Origin) (LinkState, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (LinkState, error) {
		row, _, state, err := inspect(ctx, token)
		if err != nil || state != LinkValid {
			return state, err
		}

		now := date.Now(ctx)
		// Of two requests with the same link, only one changes the row.
		spent, err := model.Query[models.EmailVerificationToken]().
			Where("id", "=", row.ID).
			WhereNull("consumed_at").
			Update(ctx, db.Values{"consumed_at": now})
		if err != nil {
			return "", fmt.Errorf("spend confirmation link: %w", err)
		}
		if spent == 0 {
			_, _, state, err := inspect(ctx, token)

			return state, err
		}

		_, err = model.Query[models.User]().
			Where("id", "=", row.UserID).
			WhereNull("email_verified_at").
			Update(ctx, db.Values{"email_verified_at": now})
		if err != nil {
			return "", fmt.Errorf("confirm account: %w", err)
		}
		err = audit.Record(ctx, audit.Event{
			Action: audit.AccountEmailConfirmed, Result: models.AuditSuccess, ActorUserID: row.UserID, Origin: origin,
		})
		if err != nil {
			return "", err
		}

		return LinkConfirmed, nil
	})
}

func inspect(ctx context.Context, token string) (models.EmailVerificationToken, models.User, LinkState, error) {
	var user models.User

	row, err := model.Query[models.EmailVerificationToken]().Where("token_hash", "=", hashToken(token)).First(ctx)
	if db.IsNotFound(err) {
		return row, user, LinkInvalid, nil
	}
	if err != nil {
		return row, user, "", fmt.Errorf("find confirmation link: %w", err)
	}

	user, err = model.Find[models.User](ctx, row.UserID)
	if err != nil {
		return row, user, "", fmt.Errorf("find account of confirmation link: %w", err)
	}

	switch {
	case user.Email != row.Email:
		return row, user, LinkInvalid, nil
	case user.EmailVerifiedAt != nil:
		return row, user, LinkConfirmed, nil
	case row.ConsumedAt != nil:
		return row, user, LinkInvalid, nil
	case !date.Now(ctx).Before(row.ExpiresAt):
		return row, user, LinkExpired, nil
	}

	return row, user, LinkValid, nil
}

// SignedIn records a successful sign-in.
func (s *Service) SignedIn(ctx context.Context, user models.User, origin audit.Origin) error {
	return audit.Record(ctx, audit.Event{
		Action: audit.AccountLogin, Result: models.AuditSuccess, ActorUserID: user.ID, Origin: origin,
	})
}

// SignInBlocked records a sign-in refused because the account is unconfirmed.
func (s *Service) SignInBlocked(ctx context.Context, user models.User, origin audit.Origin) error {
	return audit.Record(ctx, audit.Event{
		Action: audit.AccountLoginBlockedUnverified, Result: models.AuditDenied, ActorUserID: user.ID, Origin: origin,
	})
}

// SignedOut records a sign-out.
func (s *Service) SignedOut(ctx context.Context, userID int64, origin audit.Origin) error {
	return audit.Record(ctx, audit.Event{
		Action: audit.AccountLogout, Result: models.AuditSuccess, ActorUserID: userID, Origin: origin,
	})
}

// PasswordWasReset drops any confirmation link sent before the reset and
// records it. An unconfirmed account stays unconfirmed.
func (s *Service) PasswordWasReset(ctx context.Context, user models.User, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		if _, err := model.Query[models.EmailVerificationToken]().Where("user_id", "=", user.ID).Delete(ctx); err != nil {
			return fmt.Errorf("drop confirmation link: %w", err)
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.AccountPasswordReset, Result: models.AuditSuccess, ActorUserID: user.ID, Origin: origin,
		})
	})
}

func lockByEmail(ctx context.Context, email string) (models.User, bool, error) {
	user, err := model.Query[models.User]().Where("email", "=", email).LockForUpdate().First(ctx)
	if db.IsNotFound(err) {
		return user, false, nil
	}
	if err != nil {
		return user, false, fmt.Errorf("find account: %w", err)
	}

	return user, true, nil
}
