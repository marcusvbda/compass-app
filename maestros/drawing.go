package maestros

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"image/png"
	"log/slog"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/queue"
	"go.laravel.com/storage"

	"app/models"
	"app/workspaces"
)

// The limits of an own drawing. The browser keeps it within the same side.
const (
	MaxDrawingBytes = 3 << 20
	MaxDrawingSide  = 768
)

const dataPrefix = "data:image/png;base64,"

// ErrDrawing reports a drawing that is not a PNG within the limits.
var ErrDrawing = errors.New("the drawing is not an acceptable PNG")

// DecodeDrawing reads the data URL the browser sends, and accepts it only by
// what it contains.
func DecodeDrawing(dataURL string) ([]byte, error) {
	encoded, found := strings.CutPrefix(dataURL, dataPrefix)
	if !found || base64.StdEncoding.DecodedLen(len(encoded)) > MaxDrawingBytes+4 {
		return nil, ErrDrawing
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(data) > MaxDrawingBytes {
		return nil, ErrDrawing
	}
	// The header alone, so an image made to exhaust memory is never decoded.
	config, err := png.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width > MaxDrawingSide || config.Height > MaxDrawingSide {
		return nil, ErrDrawing
	}

	return data, nil
}

// Discard removes a staged drawing that nothing will store.
func Discard(ctx context.Context, staged string) {
	if staged == "" {
		return
	}
	if err := storage.Delete(ctx, staged); err != nil {
		slog.WarnContext(ctx, "staged drawing not removed", "error", err)
	}
}

func directory(workspaceID int64) string {
	return fmt.Sprintf("workspaces/%d", workspaceID)
}

// fileName makes the stored name. The client's is never used.
func fileName() string {
	var random [16]byte
	// Read never fails: it stops the program instead.
	_, _ = rand.Read(random[:])

	return hex.EncodeToString(random[:]) + ".png"
}

func stage(ctx context.Context, workspaceID int64, data []byte) (string, error) {
	path := directory(workspaceID) + "/staging/" + fileName()
	if err := storage.Put(ctx, path, data); err != nil {
		return "", fmt.Errorf("stage the drawing: %w", err)
	}

	return path, nil
}

// StoreDrawing turns a staged drawing into the maestro's. It is safe to run
// twice, and does nothing once a newer drawing replaced its own.
type StoreDrawing struct {
	WorkspaceID int64  `json:"workspace_id"`
	Staged      string `json:"staged"`
}

// JobOptions implements the job's retry policy.
func (StoreDrawing) JobOptions() queue.Options {
	return queue.Options{Tries: 5, Backoff: []time.Duration{5 * time.Second, 30 * time.Second, 2 * time.Minute}}
}

// Handle re-encodes the drawing, which drops anything hidden in the file, and
// stores it under a new name of the workspace's own.
func (j StoreDrawing) Handle(ctx context.Context) error {
	maestro, err := Find(ctx, j.WorkspaceID)
	if err != nil {
		return err
	}
	if maestro.StagedDrawingPath == nil || *maestro.StagedDrawingPath != j.Staged {
		Discard(ctx, j.Staged)

		return nil
	}

	data, err := storage.Get(ctx, j.Staged)
	if err != nil {
		return fmt.Errorf("read the staged drawing: %w", err)
	}
	image, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return queue.Fail(fmt.Errorf("decode the drawing: %w", err))
	}
	var clean bytes.Buffer
	if err := png.Encode(&clean, image); err != nil {
		return queue.Fail(fmt.Errorf("encode the drawing: %w", err))
	}
	path := directory(j.WorkspaceID) + "/drawings/" + fileName()
	if err := storage.Put(ctx, path, clean.Bytes()); err != nil {
		return fmt.Errorf("store the drawing: %w", err)
	}

	// Only while this is still the staged drawing.
	updated, err := model.Query[models.Maestro]().
		Where("workspace_id", "=", j.WorkspaceID).
		Where("staged_drawing_path", "=", j.Staged).
		Update(ctx, db.Values{"drawing_path": path, "staged_drawing_path": nil, "drawing_failed_at": nil})
	if err != nil {
		return fmt.Errorf("save the drawing: %w", err)
	}
	if updated == 0 {
		Discard(ctx, path)
	} else if maestro.DrawingPath != nil {
		Discard(ctx, *maestro.DrawingPath)
	}
	Discard(ctx, j.Staged)
	workspaces.NotifySetup(ctx, j.WorkspaceID)

	return nil
}

// Failed marks the drawing, so that the screens stop waiting for it.
func (j StoreDrawing) Failed(ctx context.Context, cause error) error {
	slog.ErrorContext(ctx, "drawing not stored", "workspace_id", j.WorkspaceID, "error", cause)

	_, err := model.Query[models.Maestro]().
		Where("workspace_id", "=", j.WorkspaceID).
		Where("staged_drawing_path", "=", j.Staged).
		Update(ctx, db.Values{"staged_drawing_path": nil, "drawing_failed_at": date.Now(ctx)})
	if err != nil {
		return fmt.Errorf("mark the drawing as failed: %w", err)
	}
	Discard(ctx, j.Staged)
	workspaces.NotifySetup(ctx, j.WorkspaceID)

	return nil
}
