package accounts

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"image/jpeg"
	"log/slog"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"

	"app/audit"
	"app/models"
	"app/workspaces"
)

// The limits of a photo. The browser cuts it to this side before sending it.
const (
	MaxPhotoBytes = 150 << 10
	MaxPhotoSide  = 256
)

const photoPrefix = "data:image/jpeg;base64,"

var (
	// ErrPhoto reports a photo that is not a JPEG within the limits.
	ErrPhoto = errors.New("the photo is not an acceptable JPEG")
	// ErrNoPhoto reports that there is no photo the viewer may see.
	ErrNoPhoto = errors.New("there is no photo to see")
)

// DecodePhoto reads the data URL the browser sends, accepts it only by what it
// contains, and encodes it again, which drops anything else the file carried.
func DecodePhoto(dataURL string) ([]byte, error) {
	encoded, found := strings.CutPrefix(dataURL, photoPrefix)
	if !found || base64.StdEncoding.DecodedLen(len(encoded)) > MaxPhotoBytes+4 {
		return nil, ErrPhoto
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(data) > MaxPhotoBytes {
		return nil, ErrPhoto
	}
	// The header alone, so an image made to exhaust memory is never decoded.
	config, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width > MaxPhotoSide || config.Height > MaxPhotoSide {
		return nil, ErrPhoto
	}
	image, err := jpeg.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, ErrPhoto
	}
	var clean bytes.Buffer
	if err := jpeg.Encode(&clean, image, &jpeg.Options{Quality: 90}); err != nil {
		return nil, fmt.Errorf("encode the photo: %w", err)
	}

	return clean.Bytes(), nil
}

// Profile is how a person appears to others, already validated.
type Profile struct {
	Name string
	// Color is the avatar's, or nil to leave it as it is.
	Color *string
	// Photo is a new one from [DecodePhoto], or nil.
	Photo []byte
	// RemovePhoto drops the one there is.
	RemovePhoto bool
}

// UpdateProfile saves the person's name, color, and photo together.
//
// A new photo is written before the transaction and removed if it fails. The
// one it replaces is removed only after the commit.
func UpdateProfile(ctx context.Context, userID int64, profile Profile, origin audit.Origin) error {
	stored := ""
	if profile.Photo != nil {
		stored = photoName(userID)
		if err := storage.Put(ctx, stored, profile.Photo); err != nil {
			return fmt.Errorf("store the photo: %w", err)
		}
	}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		// Locked, so that of two changes at once each removes what it replaced.
		user, err := model.Query[models.User]().Where("id", "=", userID).LockForUpdate().First(ctx)
		if err != nil {
			return fmt.Errorf("find account: %w", err)
		}

		values := db.Values{"name": profile.Name}
		if profile.Color != nil {
			values["avatar_color"] = *profile.Color
		}
		if stored != "" || profile.RemovePhoto {
			values["avatar_path"] = nil
			if stored != "" {
				values["avatar_path"] = stored
			}
			if old := user.AvatarPath; old != nil {
				err := db.AfterCommit(ctx, func(ctx context.Context) error {
					discardPhoto(ctx, *old)

					return nil
				})
				if err != nil {
					return fmt.Errorf("remove the photo after the commit: %w", err)
				}
			}
		}
		if _, err := model.Query[models.User]().Where("id", "=", userID).Update(ctx, values); err != nil {
			return fmt.Errorf("save profile: %w", err)
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.AccountUpdated, Result: models.AuditSuccess, ActorUserID: userID, Origin: origin,
		})
	})
	if err != nil && stored != "" {
		// Even when what failed the transaction was the request being given up.
		discardPhoto(context.WithoutCancel(ctx), stored)
	}

	return err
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

// photoName makes the stored name, under the person's own prefix: they may
// belong to several workspaces. The client's name is never used.
func photoName(userID int64) string {
	var random [16]byte
	// Read never fails: it stops the program instead.
	_, _ = rand.Read(random[:])

	return fmt.Sprintf("users/%d/avatar/%s.jpg", userID, hex.EncodeToString(random[:]))
}

// discardPhoto removes a file nothing refers to. One left behind harms nobody,
// so a failure is only logged.
func discardPhoto(ctx context.Context, path string) {
	if err := storage.Delete(ctx, path); err != nil {
		slog.WarnContext(ctx, "photo not removed", "error", err)
	}
}
