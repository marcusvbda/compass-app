package models

import (
	"strconv"
	"time"

	"app/photos"
)

// TaskVisibility is who sees the tasks of a team.
type TaskVisibility string

const (
	// VisibilityOwn shows each person only their own tasks.
	VisibilityOwn TaskVisibility = "own"
	// VisibilityAll shows everyone every task.
	VisibilityAll TaskVisibility = "all"
)

type Workspace struct {
	ID          int64   `json:"id"`
	Name        string  `json:"name"`
	AccentColor string  `json:"accent_color" db:",default"`
	About       *string `json:"about"`
	// LogoColor is nil while the logo follows the accent color.
	LogoColor *string `json:"logo_color"`
	// LogoPath is where the logo is stored. Screens get [Workspace.LogoURL].
	LogoPath       *string        `json:"-"`
	TaskVisibility TaskVisibility `json:"task_visibility" db:",default"`
	// Timezone is the IANA name of where the workspace's days begin and end.
	Timezone        string `json:"timezone" db:",default"`
	CreatedByUserID *int64 `json:"-"`
	// CreationKey names the onboarding that made it, so that repeating the request
	// makes no other.
	CreationKey *string   `json:"-"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// LogoURL is where the app serves the workspace's logo, or nil without one. It
// changes with the picture, as [User.AvatarURL] does.
func (w Workspace) LogoURL() *string {
	if w.LogoPath == nil {
		return nil
	}
	url := "/workspaces/" + strconv.FormatInt(w.ID, 10) + "/logo?v=" + photos.Version(*w.LogoPath)

	return &url
}
