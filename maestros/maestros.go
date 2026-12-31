// Package maestros keeps each workspace's assistant as its owner configured it.
package maestros

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/models"
)

// ErrNoDrawing reports the own shape chosen with no drawing, new or kept.
var ErrNoDrawing = errors.New("the own shape needs a drawing")

// The shape that uses the person's own drawing, and the one whose eyes are fixed.
const (
	ShapeOwn  = "own"
	ShapeBall = "ball"
)

// Eyes is where the eyes of a shape are, in the pixels of the character's canvas.
type Eyes struct {
	X, Y, Scale, Spread float64
}

// Settings is what an owner configures, already validated.
type Settings struct {
	Name     string
	Shape    string
	EyeColor string
	Tone     string
	// Eyes is ignored for the ball.
	Eyes *Eyes
	// Drawing is a new PNG for the own shape, or nil to keep the one there is.
	Drawing []byte
	// SkinColor comes with a drawing.
	SkinColor string
}

// Default is the maestro of a workspace that has not configured one.
func Default(workspaceID int64) models.Maestro {
	return models.Maestro{
		WorkspaceID: workspaceID,
		Name:        "Tom",
		Shape:       ShapeBall,
		EyeColor:    "#17b765",
		Tone:        "light",
		Autonomy:    "medium",
	}
}

// Find returns the workspace's maestro, or the default one.
func Find(ctx context.Context, workspaceID int64) (models.Maestro, error) {
	maestro, err := model.Query[models.Maestro]().Where("workspace_id", "=", workspaceID).First(ctx)
	if db.IsNotFound(err) {
		return Default(workspaceID), nil
	}
	if err != nil {
		return maestro, fmt.Errorf("find maestro: %w", err)
	}

	return maestro, nil
}

// Save writes the settings, in a transaction of its own or the caller's. A new
// drawing is kept aside and stored by a job after the commit. staged is its
// temporary file, which a caller whose transaction fails discards with
// [Discard].
func Save(ctx context.Context, workspaceID int64, settings Settings) (staged string, err error) {
	err = db.Transaction(ctx, func(ctx context.Context) error {
		maestro, err := ensure(ctx, workspaceID)
		if err != nil {
			return err
		}

		values := db.Values{
			"name": settings.Name, "shape": settings.Shape, "eye_color": settings.EyeColor, "tone": settings.Tone,
			"eye_x": nil, "eye_y": nil, "eye_scale": nil, "eye_spread": nil,
		}
		if eyes := settings.Eyes; eyes != nil && settings.Shape != ShapeBall {
			values["eye_x"], values["eye_y"], values["eye_scale"], values["eye_spread"] = eyes.X, eyes.Y, eyes.Scale, eyes.Spread
		}
		if settings.Shape == ShapeOwn {
			if settings.Drawing == nil {
				if maestro.DrawingPath == nil && maestro.StagedDrawingPath == nil {
					return ErrNoDrawing
				}
			} else {
				staged, err = stage(ctx, workspaceID, settings.Drawing)
				if err != nil {
					return err
				}
				values["staged_drawing_path"] = staged
				values["skin_color"] = settings.SkinColor
				values["drawing_failed_at"] = nil
			}
		}

		if _, err := model.Query[models.Maestro]().Where("id", "=", maestro.ID).Update(ctx, values); err != nil {
			return fmt.Errorf("save maestro: %w", err)
		}
		if staged != "" {
			// Waits for the commit.
			if _, err := queue.Dispatch(ctx, StoreDrawing{WorkspaceID: workspaceID, Staged: staged}); err != nil {
				return fmt.Errorf("queue the drawing: %w", err)
			}
		}

		return nil
	})

	return staged, err
}

// SetAutonomy decides how far the maestro goes on its own.
func SetAutonomy(ctx context.Context, workspaceID int64, level string) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		maestro, err := ensure(ctx, workspaceID)
		if err != nil {
			return err
		}
		if _, err := model.Query[models.Maestro]().Where("id", "=", maestro.ID).Update(ctx, db.Values{"autonomy": level}); err != nil {
			return fmt.Errorf("set autonomy: %w", err)
		}

		return nil
	})
}

// ensure returns the workspace's row, created with the defaults if missing.
func ensure(ctx context.Context, workspaceID int64) (models.Maestro, error) {
	maestro, err := model.Query[models.Maestro]().Where("workspace_id", "=", workspaceID).LockForUpdate().First(ctx)
	if db.IsNotFound(err) {
		maestro = Default(workspaceID)
		if err := model.Create(ctx, &maestro); err != nil {
			return maestro, fmt.Errorf("create maestro: %w", err)
		}

		return maestro, nil
	}
	if err != nil {
		return maestro, fmt.Errorf("find maestro: %w", err)
	}

	return maestro, nil
}

// DrawingState says how far the person's own drawing got.
type DrawingState string

const (
	DrawingNone    DrawingState = "none"
	DrawingPending DrawingState = "pending"
	DrawingStored  DrawingState = "stored"
	DrawingFailed  DrawingState = "failed"
)

// StateOfDrawing reads the state from the maestro's row.
func StateOfDrawing(maestro models.Maestro) DrawingState {
	switch {
	case maestro.Shape != ShapeOwn:
		return DrawingNone
	case maestro.DrawingFailedAt != nil:
		return DrawingFailed
	case maestro.StagedDrawingPath != nil:
		return DrawingPending
	case maestro.DrawingPath != nil:
		return DrawingStored
	default:
		return DrawingNone
	}
}
