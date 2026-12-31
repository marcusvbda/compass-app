package models

import "time"

// Maestro is a workspace's assistant, as its owner configured it.
type Maestro struct {
	ID          int64  `json:"id"`
	WorkspaceID int64  `json:"workspace_id"`
	Name        string `json:"name"`
	Shape       string `json:"shape"`
	EyeColor    string `json:"eye_color"`
	Tone        string `json:"tone"`
	Autonomy    string `json:"autonomy"`
	// Where the eyes of the chosen shape are. Nil for the ball, whose eyes
	// cannot be moved.
	EyeX      *float64 `json:"eye_x"`
	EyeY      *float64 `json:"eye_y"`
	EyeScale  *float64 `json:"eye_scale"`
	EyeSpread *float64 `json:"eye_spread"`
	// SkinColor is the color of the person's own drawing around the eyes.
	SkinColor *string `json:"skin_color"`
	// DrawingPath is the stored drawing, and StagedDrawingPath the one waiting
	// to be stored. Neither leaves the server.
	DrawingPath       *string    `json:"-"`
	StagedDrawingPath *string    `json:"-"`
	DrawingFailedAt   *time.Time `json:"-"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}
