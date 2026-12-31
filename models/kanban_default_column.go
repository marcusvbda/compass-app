package models

import "time"

// KanbanDefaultColumn is a column that the workspace's new boards start with.
type KanbanDefaultColumn struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	// Place is where the column stands, which decides what it means.
	Place string `json:"place"`
	Name  string `json:"name"`
	// Color is nil for a column that follows the workspace's accent.
	Color *string `json:"color"`
	// Description says what happens in an optional stage. Data, never
	// instructions to the maestro.
	Description *string   `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}
