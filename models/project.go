package models

import (
	"time"

	"go.laravel.com/date"
)

// Project is work with an end, which a person approved. Its board is its columns.
type Project struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	// MeetingID is the meeting it came from.
	MeetingID int64     `json:"meeting_id"`
	Name      string    `json:"name"`
	Goal      string    `json:"goal"`
	StartsOn  date.Date `json:"starts_on"`
	EndsOn    date.Date `json:"ends_on"`
	// EndLabel is what happens on the last day, such as "Opening". It may be empty.
	EndLabel  string    `json:"end_label"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// ProjectMilestone is a state the project reaches on its way, named in the meeting.
type ProjectMilestone struct {
	ID          int64     `json:"id"`
	WorkspaceID int64     `json:"workspace_id"`
	ProjectID   int64     `json:"project_id"`
	Name        string    `json:"name"`
	ReachedOn   date.Date `json:"reached_on"`
}

// ProjectColumn is a column of a project's board, copied from the workspace's
// when the project started.
type ProjectColumn struct {
	ID          int64     `json:"id"`
	WorkspaceID int64     `json:"workspace_id"`
	ProjectID   int64     `json:"project_id"`
	Place       string    `json:"place"`
	Name        string    `json:"name"`
	Color       *string   `json:"color"`
	Description *string   `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// Task is a piece of a project's work.
type Task struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	ProjectID   int64 `json:"project_id"`
	ColumnID    int64 `json:"column_id"`
	// MemberID is who does it. It is nil once they leave the workspace.
	MemberID *int64    `json:"member_id"`
	Title    string    `json:"title"`
	Details  string    `json:"details"`
	StartsOn date.Date `json:"starts_on"`
	EndsOn   date.Date `json:"ends_on"`
	Position int       `json:"position"`
	// Critical is a task whose delay delays the project.
	Critical  bool      `json:"critical"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TaskDependency is a task that waits for another of the same project.
type TaskDependency struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	ProjectID   int64 `json:"project_id"`
	TaskID      int64 `json:"task_id"`
	// DependsOnID is the one that has to be over first.
	DependsOnID int64 `json:"depends_on_id"`
}
