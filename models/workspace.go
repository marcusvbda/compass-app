package models

import "time"

// TaskVisibility is who sees the tasks of a team.
type TaskVisibility string

const (
	// VisibilityOwn shows each person only their own tasks.
	VisibilityOwn TaskVisibility = "own"
	// VisibilityAll shows everyone every task.
	VisibilityAll TaskVisibility = "all"
)

type Workspace struct {
	ID             int64          `json:"id"`
	Name           string         `json:"name"`
	AccentColor    string         `json:"accent_color" db:",default"`
	About          *string        `json:"about"`
	TaskVisibility TaskVisibility `json:"task_visibility" db:",default"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
}
