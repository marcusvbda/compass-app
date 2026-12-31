package accounts

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
	"app/photos"
	"app/workspaces"
)

// ErrNoPhoto reports that there is no photo the viewer may see.
var ErrNoPhoto = errors.New("there is no photo to see")

// Profile is how a person appears to others, already validated.
type Profile struct {
	Name string
	// Color is the avatar's, or nil to leave it as it is.
	Color *string
	Photo photos.Change
}

// UpdateProfile saves the person's name, color, and photo together.
func UpdateProfile(ctx context.Context, userID int64, profile Profile, origin audit.Origin) error {
	// Under the person's own prefix: they may belong to several workspaces.
	directory := fmt.Sprintf("users/%d/avatar", userID)

	return profile.Photo.Save(ctx, directory, func(ctx context.Context, path *string, changed bool) (*string, error) {
		// Locked, so that of two changes at once each removes what it replaced.
		user, err := model.Query[models.User]().Where("id", "=", userID).LockForUpdate().First(ctx)
		if err != nil {
			return nil, fmt.Errorf("find account: %w", err)
		}

		values := db.Values{"name": profile.Name}
		if profile.Color != nil {
			values["avatar_color"] = *profile.Color
		}
		var unused *string
		if changed {
			values["avatar_path"] = path
			unused = user.AvatarPath
		}
		if _, err := model.Query[models.User]().Where("id", "=", userID).Update(ctx, values); err != nil {
			return nil, fmt.Errorf("save profile: %w", err)
		}

		return unused, audit.Record(ctx, audit.Event{
			Action: audit.AccountUpdated, Result: models.AuditSuccess, ActorUserID: userID, Origin: origin,
		})
	})
}

// PhotoPath returns where userID's photo is stored, if the viewer may see it:
// their own, or that of someone in the workspace they are working in, which is
// zero without one. Anything else is [ErrNoPhoto].
func PhotoPath(ctx context.Context, viewerID, workspaceID, userID int64) (string, error) {
	if viewerID != userID {
		if workspaceID == 0 {
			return "", ErrNoPhoto
		}
		colleague, err := workspaces.Belongs(ctx, userID, workspaceID)
		if err != nil {
			return "", err
		}
		if !colleague {
			return "", ErrNoPhoto
		}
	}

	user, err := model.Query[models.User]().Where("id", "=", userID).First(ctx)
	if db.IsNotFound(err) {
		return "", ErrNoPhoto
	}
	if err != nil {
		return "", fmt.Errorf("find account: %w", err)
	}
	if user.AvatarPath == nil {
		return "", ErrNoPhoto
	}

	return *user.AvatarPath, nil
}
