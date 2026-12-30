// Package demo creates the sample accounts used on a developer's machine.
package demo

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/models"
)

// Account is one sample sign-in.
type Account struct {
	Name     string
	Email    string
	Password string
}

// Settings holds the values read from the SEED_* environment variables.
type Settings struct {
	Owner      Account
	Operator   Account
	Unverified Account
}

// FromEnv reads the settings. Nothing is validated here, because they are only
// needed by the commands that seed.
func FromEnv(env *config.Env) Settings {
	account := func(prefix string) Account {
		return Account{
			Name:     strings.TrimSpace(env.String(prefix + "_NAME")),
			Email:    strings.ToLower(strings.TrimSpace(env.String(prefix + "_EMAIL"))),
			Password: env.String(prefix + "_PASSWORD"),
		}
	}

	return Settings{
		Owner:      account("SEED_OWNER"),
		Operator:   account("SEED_OPERATOR"),
		Unverified: account("SEED_UNVERIFIED"),
	}
}

// ErrEnvironment reports an attempt to seed sample accounts outside a
// developer's machine or a test run.
var ErrEnvironment = errors.New("sample accounts can only be seeded when APP_ENV is local or testing")

// SeedAccounts creates the two confirmed sample accounts. Neither belongs to a
// workspace, so signing in opens the onboarding. Running it again changes
// nothing, existing passwords included.
func SeedAccounts(ctx context.Context, settings Settings) error {
	if err := allowed(ctx); err != nil {
		return err
	}

	err := errors.Join(
		settings.Owner.validate("SEED_OWNER"),
		settings.Operator.validate("SEED_OPERATOR"),
	)
	if err != nil {
		return err
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		for _, account := range []Account{settings.Owner, settings.Operator} {
			if _, err := account.firstOrCreate(ctx, true); err != nil {
				return err
			}
		}

		return nil
	})
}

// SeedUnverifiedAccount creates an account whose email was never confirmed. It
// does nothing when SEED_UNVERIFIED_EMAIL is empty.
func SeedUnverifiedAccount(ctx context.Context, settings Settings) error {
	if err := allowed(ctx); err != nil {
		return err
	}

	if settings.Unverified.Email == "" {
		return nil
	}

	if err := settings.Unverified.validate("SEED_UNVERIFIED"); err != nil {
		return err
	}

	_, err := settings.Unverified.firstOrCreate(ctx, false)

	return err
}

// allowed is independent of the framework's production prompt, which --force
// skips.
func allowed(ctx context.Context) error {
	switch config.From(ctx).App.Env {
	case config.Local, config.Testing:
		return nil
	default:
		return ErrEnvironment
	}
}

func require(name, value string) error {
	if value == "" {
		return fmt.Errorf("%s is not set", name)
	}

	return nil
}

func (a Account) validate(prefix string) error {
	return errors.Join(
		require(prefix+"_NAME", a.Name),
		require(prefix+"_EMAIL", a.Email),
		require(prefix+"_PASSWORD", a.Password),
	)
}

func (a Account) firstOrCreate(ctx context.Context, verified bool) (models.User, error) {
	password, err := hash.Make(ctx, a.Password)
	if err != nil {
		return models.User{}, fmt.Errorf("hash password: %w", err)
	}

	values := db.Values{"name": a.Name, "password": password}
	if verified {
		values["email_verified_at"] = date.Now(ctx)
	}

	user, _, err := model.FirstOrCreate[models.User](ctx, db.Values{"email": a.Email}, values)
	if err != nil {
		return models.User{}, fmt.Errorf("create sample account: %w", err)
	}

	return user, nil
}
