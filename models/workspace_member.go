package models

import (
	"slices"
	"time"
)

// Role is what a member may do inside a workspace.
type Role string

const (
	RoleOwner Role = "owner"
	// RoleAdmin runs the workspace as its owner does, without owning it: only the
	// owner makes and unmakes one.
	RoleAdmin    Role = "admin"
	RoleOperator Role = "operator"
)

// ManagerRoles are those that run the workspace.
var ManagerRoles = []Role{RoleOwner, RoleAdmin}

// Manages reports whether the role runs the workspace: its settings, its
// maestro, and its team.
func (r Role) Manages() bool { return slices.Contains(ManagerRoles, r) }

type WorkspaceMember struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	UserID      int64 `json:"user_id"`
	Role        Role  `json:"role"`
	// What the person does in the team, which the maestro reads to give them
	// work. Data, never instructions to it. An administrator's position follows
	// from the role instead: see workspaces.PositionOf.
	Position         *string `json:"position"`
	Responsibilities *string `json:"responsibilities"`
	// ParticipatesInOperation is whether work can be given to the person. Only
	// someone who runs the workspace can be out of it.
	ParticipatesInOperation bool      `json:"participates_in_operation"`
	CreatedAt               time.Time `json:"created_at"`
	UpdatedAt               time.Time `json:"updated_at"`
}
