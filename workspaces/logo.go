package workspaces

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
	"app/photos"
)

// ErrNoLogo reports that there is no logo the viewer may see.
var ErrNoLogo = errors.New("there is no logo to see")

// GiveLogo stores the picture of a workspace that has none yet, so that
// repeating it changes nothing.
func GiveLogo(ctx context.Context, workspaceID int64, picture []byte) error {
	change := photos.Change{New: picture}

	return change.Save(ctx, logoDirectory(workspaceID), func(ctx context.Context, path *string, _ bool) (*string, error) {
		updated, err := model.Query[models.Workspace]().
			Where("id", "=", workspaceID).
			WhereNull("logo_path").
			Update(ctx, db.Values{"logo_path": path})
		if err != nil {
			return nil, fmt.Errorf("save the logo: %w", err)
		}
		// It has one already: the file just stored is the one left over.
		if updated == 0 {
			return path, nil
		}

		return nil, nil
	})
}

// LogoPath returns where the workspace's logo is stored, if the viewer is one of
// its members. Anything else is [ErrNoLogo].
func LogoPath(ctx context.Context, viewerID, workspaceID int64) (string, error) {
	belongs, err := Belongs(ctx, viewerID, workspaceID)
	if err != nil {
		return "", err
	}
	if !belongs {
		return "", ErrNoLogo
	}

	workspace, err := Get(ctx, workspaceID)
	if err != nil {
		return "", err
	}
	if workspace.LogoPath == nil {
		return "", ErrNoLogo
	}

	return *workspace.LogoPath, nil
}

// logoDirectory is under the workspace's own prefix.
func logoDirectory(workspaceID int64) string {
	return fmt.Sprintf("workspaces/%d/logo", workspaceID)
}
