package workspaces

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

// MaxOwned is how many workspaces one person may own. Plans will decide this;
// until then it is the same for everyone, and only [Create] reads it.
const MaxOwned = 2

// ErrOwnedLimit reports a user who already owns as many workspaces as allowed.
var ErrOwnedLimit = errors.New("the user owns as many workspaces as allowed")

// Create makes a workspace and its owner membership together.
func Create(ctx context.Context, ownerID int64, name string) (models.Workspace, error) {
	workspace := models.Workspace{Name: name}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		// Holds the owner's row, so that two requests cannot both pass the count.
		if _, err := model.Query[models.User]().Where("id", "=", ownerID).LockForUpdate().First(ctx); err != nil {
			return fmt.Errorf("lock owner: %w", err)
		}

		owned, err := model.Query[models.WorkspaceMember]().
			Where("user_id", "=", ownerID).
			Where("role", "=", models.RoleOwner).
			Count(ctx)
		if err != nil {
			return fmt.Errorf("count owned workspaces: %w", err)
		}
		if owned >= MaxOwned {
			return ErrOwnedLimit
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
