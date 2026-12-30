package models

import "time"

// Role is what a member may do inside a workspace.
type Role string

const (
	RoleOwner    Role = "owner"
	RoleOperator Role = "operator"
)

type WorkspaceMember struct {
	ID          int64     `json:"id"`
	WorkspaceID int64     `json:"workspace_id"`
	UserID      int64     `json:"user_id"`
	Role        Role      `json:"role"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}
