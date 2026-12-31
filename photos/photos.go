// Package photos accepts and keeps the small pictures that stand for a person
// or a workspace.
package photos

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"image/jpeg"
	"log/slog"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/storage"
)

// The limits of a picture. The browser cuts it to this side before sending it.
const (
	MaxBytes = 150 << 10
	MaxSide  = 256
)

const prefix = "data:image/jpeg;base64,"

// ErrPhoto reports a picture that is not a JPEG within the limits.
var ErrPhoto = errors.New("the photo is not an acceptable JPEG")

// Decode reads the data URL the browser sends, accepts it only by what it
// contains, and encodes it again, which drops anything else the file carried.
func Decode(dataURL string) ([]byte, error) {
	encoded, found := strings.CutPrefix(dataURL, prefix)
	if !found || base64.StdEncoding.DecodedLen(len(encoded)) > MaxBytes+4 {
		return nil, ErrPhoto
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(data) > MaxBytes {
		return nil, ErrPhoto
	}
	// The header alone, so an image made to exhaust memory is never decoded.
	config, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width > MaxSide || config.Height > MaxSide {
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

// Change is what to do with a record's picture. The zero value keeps it.
type Change struct {
	// New is one from [Decode].
	New []byte
	// Remove drops the one there is.
	Remove bool
}

// Write saves a record in the transaction of ctx. changed says whether the
// record takes path, which is nil for no picture. It returns the path that no
// record refers to anymore, if any.
type Write func(ctx context.Context, path *string, changed bool) (unused *string, err error)

// Save makes the change around write.
//
// A new picture is stored under directory before the transaction, and removed if
// it fails. A file no record refers to is removed only after the commit.
func (c Change) Save(ctx context.Context, directory string, write Write) error {
	stored := ""
	if c.New != nil {
		stored = name(directory)
		if err := storage.Put(ctx, stored, c.New); err != nil {
			return fmt.Errorf("store the photo: %w", err)
		}
	}
	var path *string
	if stored != "" {
		path = &stored
	}

	err := db.Transaction(ctx, func(ctx context.Context) error {
		unused, err := write(ctx, path, stored != "" || c.Remove)
		if err != nil || unused == nil {
			return err
		}
		old := *unused
		err = db.AfterCommit(ctx, func(ctx context.Context) error {
			discard(ctx, old)

			return nil
		})
		if err != nil {
			return fmt.Errorf("remove the photo after the commit: %w", err)
		}

		return nil
	})
	if err != nil && stored != "" {
		// Even when what failed the transaction was the request being given up.
		discard(context.WithoutCancel(ctx), stored)
	}

	return err
}

// Version tells one stored picture from another without saying where it is, so
// that a browser never shows the one before.
func Version(path string) string {
	sum := sha256.Sum256([]byte(path))

	return hex.EncodeToString(sum[:8])
}

// name makes the stored name. The client's is never used.
func name(directory string) string {
	var random [16]byte
	// Read never fails: it stops the program instead.
	_, _ = rand.Read(random[:])

	return directory + "/" + hex.EncodeToString(random[:]) + ".jpg"
}

// discard removes a file nothing refers to. One left behind harms nobody, so a
// failure is only logged.
func discard(ctx context.Context, path string) {
	if err := storage.Delete(ctx, path); err != nil {
		slog.WarnContext(ctx, "photo not removed", "error", err)
	}
}
