package workspaces

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
	"app/photos"
)

// Get returns the workspace.
func Get(ctx context.Context, workspaceID int64) (models.Workspace, error) {
	workspace, err := model.Find[models.Workspace](ctx, workspaceID)
	if err != nil {
		return models.Workspace{}, fmt.Errorf("find workspace: %w", err)
	}

	return workspace, nil
}

// Update changes how the workspace looks and what is known about it.
func Update(
	ctx context.Context, workspaceID, actorID int64, details Details, logo photos.Change, origin audit.Origin,
) error {
	return logo.Save(ctx, logoDirectory(workspaceID), func(ctx context.Context, path *string, changed bool) (*string, error) {
		// Locked, so that of two changes at once each removes what it replaced.
		workspace, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).LockForUpdate().First(ctx)
		if err != nil {
			return nil, fmt.Errorf("find workspace: %w", err)
		}

		values := db.Values{
			"name":         details.Name,
			"accent_color": details.AccentColor,
			"about":        optional(details.About),
			"logo_color":   details.LogoColor,
		}
		var unused *string
		if changed {
			values["logo_path"] = path
			unused = workspace.LogoPath
		}
		if _, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).Update(ctx, values); err != nil {
			return nil, fmt.Errorf("update workspace: %w", err)
		}

		return unused, audit.Record(ctx, audit.Event{
			Action: audit.WorkspaceUpdated, Result: models.AuditSuccess,
			ActorUserID: actorID, WorkspaceID: workspaceID, Origin: origin,
		})
	})
}

// SetTaskVisibility decides who sees the tasks of the team.
func SetTaskVisibility(ctx context.Context, workspaceID int64, visibility models.TaskVisibility) error {
	_, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).
		Update(ctx, db.Values{"task_visibility": visibility})
	if err != nil {
		return fmt.Errorf("update task visibility: %w", err)
	}

	return nil
}
