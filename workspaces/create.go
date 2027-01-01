package workspaces

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/kanban"
	"app/models"
)

// MaxOwned is how many workspaces a person can own. Plans will decide this;
// until then it is the same for everyone. Belonging to other people's
// workspaces has no limit.
const MaxOwned = 1

// ErrOwnedLimit reports someone who already owns [MaxOwned] workspaces.
var ErrOwnedLimit = errors.New("the user owns as many workspaces as they can")

// Details is what an owner decides about a workspace.
type Details struct {
	Name        string
	AccentColor string
	// About may be empty.
	About string
	// LogoColor is nil for a logo that follows the accent color.
	LogoColor      *string
	TaskVisibility models.TaskVisibility
}

// Lock holds the user's row until the transaction ends, so that two requests
// cannot both pass the limit of workspaces they own.
func Lock(ctx context.Context, userID int64) error {
	if _, err := model.Query[models.User]().Where("id", "=", userID).LockForUpdate().First(ctx); err != nil {
		return fmt.Errorf("lock user: %w", err)
	}

	return nil
}

// CanOwnAnother reports whether someone with these memberships is below
// [MaxOwned].
func CanOwnAnother(memberships []Membership) bool {
	owned := 0
	for _, membership := range memberships {
		if membership.Role == models.RoleOwner {
			owned++
		}
	}

	return owned < MaxOwned
}

// CreatedWith returns the workspace the user made with a creation key, or zero.
func CreatedWith(ctx context.Context, userID int64, key string) (int64, error) {
	workspace, err := model.Query[models.Workspace]().
		Where("created_by_user_id", "=", userID).
		Where("creation_key", "=", key).
		First(ctx)
	if db.IsNotFound(err) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("find created workspace: %w", err)
	}

	return workspace.ID, nil
}

// Create makes a workspace and its owner's place in it together. The key, which
// may be empty, is what [CreatedWith] finds it by.
func Create(
	ctx context.Context, ownerID int64, key string, details Details, duties Duties,
) (models.Workspace, error) {
	workspace := models.Workspace{
		CreatedByUserID: &ownerID,
		CreationKey:     optional(key),
		Name:            details.Name,
		AccentColor:     details.AccentColor,
		About:           optional(details.About),
		LogoColor:       details.LogoColor,
		TaskVisibility:  details.TaskVisibility,
	}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if err := Lock(ctx, ownerID); err != nil {
			return err
		}
		memberships, err := List(ctx, ownerID)
		if err != nil {
			return err
		}
		if !CanOwnAnother(memberships) {
			return ErrOwnedLimit
		}

		if err := model.Create(ctx, &workspace); err != nil {
			return fmt.Errorf("create workspace: %w", err)
		}
		member := models.WorkspaceMember{
			WorkspaceID: workspace.ID, UserID: ownerID, Role: models.RoleOwner,
			Responsibilities:        optional(duties.Responsibilities),
			ParticipatesInOperation: duties.ParticipatesInOperation,
		}
		if err := model.Create(ctx, &member); err != nil {
			return fmt.Errorf("add owner: %w", err)
		}

		return kanban.Seed(ctx, workspace.ID)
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
