package workspaces

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

// ErrAlreadyMember reports a user who already belongs to a workspace. For now a
// person belongs to at most one, as owner or operator; the database enforces it.
var ErrAlreadyMember = errors.New("the user already belongs to a workspace")

// Details is what an owner decides about a workspace.
type Details struct {
	Name        string
	AccentColor string
	// About may be empty.
	About          string
	TaskVisibility models.TaskVisibility
}

// Lock holds the user's row until the transaction ends, so that two requests
// cannot both give the user a workspace.
func Lock(ctx context.Context, userID int64) error {
	if _, err := model.Query[models.User]().Where("id", "=", userID).LockForUpdate().First(ctx); err != nil {
		return fmt.Errorf("lock user: %w", err)
	}

	return nil
}

// Create makes a workspace and its owner membership together.
func Create(ctx context.Context, ownerID int64, details Details) (models.Workspace, error) {
	workspace := models.Workspace{
		Name:           details.Name,
		AccentColor:    details.AccentColor,
		About:          optional(details.About),
		TaskVisibility: details.TaskVisibility,
	}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := Lock(ctx, ownerID); err != nil {
			return err
		}
		existing, err := Find(ctx, ownerID, 0)
		if err != nil {
			return err
		}
		if existing != nil {
			return ErrAlreadyMember
		}

		if err := model.Create(ctx, &workspace); err != nil {
			return fmt.Errorf("create workspace: %w", err)
		}
		member := models.WorkspaceMember{WorkspaceID: workspace.ID, UserID: ownerID, Role: models.RoleOwner}
		if err := model.Create(ctx, &member); err != nil {
			return fmt.Errorf("add owner: %w", err)
		}

		return nil
	})
	if err != nil {
		return models.Workspace{}, err
	}

	return workspace, nil
}

func optional(value string) *string {
	if value == "" {
		return nil
	}

	return &value
}
