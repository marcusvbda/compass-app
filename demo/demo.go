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
	WorkspaceName string
	Owner         Account
	Operator      Account
	Unverified    Account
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
		WorkspaceName: strings.TrimSpace(env.String("SEED_WORKSPACE_NAME")),
		Owner:         account("SEED_OWNER"),
		Operator:      account("SEED_OPERATOR"),
		Unverified:    account("SEED_UNVERIFIED"),
	}
}

// ErrEnvironment reports an attempt to seed sample accounts outside a
// developer's machine or a test run.
var ErrEnvironment = errors.New("sample accounts can only be seeded when APP_ENV is local or testing")

// SeedWorkspace creates one workspace with a confirmed owner and a confirmed
// operator. Running it again changes nothing, existing passwords included.
func SeedWorkspace(ctx context.Context, settings Settings) error {
	if err := allowed(ctx); err != nil {
		return err
	}

	err := errors.Join(
		require("SEED_WORKSPACE_NAME", settings.WorkspaceName),
		settings.Owner.validate("SEED_OWNER"),
		settings.Operator.validate("SEED_OPERATOR"),
	)
	if err != nil {
		return err
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		owner, err := settings.Owner.firstOrCreate(ctx, true)
		if err != nil {
			return err
		}

		workspaceID, err := ownedWorkspace(ctx, owner.ID, settings.WorkspaceName)
		if err != nil {
			return err
		}

		operator, err := settings.Operator.firstOrCreate(ctx, true)
		if err != nil {
			return err
		}

		_, _, err = model.FirstOrCreate[models.WorkspaceMember](ctx,
			db.Values{"workspace_id": workspaceID, "user_id": operator.ID},
			db.Values{"role": models.RoleOperator},
		)
		if err != nil {
			return fmt.Errorf("add operator: %w", err)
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

// ownedWorkspace returns the owner's workspace, creating it on the first run.
// Workspace names are not unique, so the membership is what identifies it.
func ownedWorkspace(ctx context.Context, ownerID int64, name string) (int64, error) {
	membership, err := model.Query[models.WorkspaceMember]().
		Where("user_id", "=", ownerID).
		Where("role", "=", models.RoleOwner).
		First(ctx)
	if err == nil {
		return membership.WorkspaceID, nil
	}
	if !db.IsNotFound(err) {
		return 0, fmt.Errorf("find owned workspace: %w", err)
	}

	workspace := models.Workspace{Name: name}
	if err := model.Create(ctx, &workspace); err != nil {
		return 0, fmt.Errorf("create workspace: %w", err)
	}

	member := models.WorkspaceMember{WorkspaceID: workspace.ID, UserID: ownerID, Role: models.RoleOwner}
	if err := model.Create(ctx, &member); err != nil {
		return 0, fmt.Errorf("add owner: %w", err)
	}

	return workspace.ID, nil
}
