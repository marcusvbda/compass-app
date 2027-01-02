// Package workspaces decides which workspace a signed-in user works in, and
// what they may do there.
package workspaces

import (
	"context"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

// Membership is a user's place in a workspace, as the database has it.
type Membership struct {
	WorkspaceID int64
	UserID      int64
	Name        string
	AccentColor string
	LogoColor   *string
	LogoURL     *string
	Role        models.Role
	// Position and Responsibilities are what the person does in the team.
	Position         string
	Responsibilities string
	// ParticipatesInOperation is whether work can be given to them.
	ParticipatesInOperation bool
}

// List returns every workspace the user belongs to, the one they joined first
// at the front.
func List(ctx context.Context, userID int64) ([]Membership, error) {
	members, err := model.Query[models.WorkspaceMember]().
		Where("user_id", "=", userID).
		OrderBy("created_at").
		OrderBy("id").
		Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list memberships: %w", err)
	}
	if len(members) == 0 {
		return nil, nil
	}

	ids := make([]int64, len(members))
	for i, member := range members {
		ids[i] = member.WorkspaceID
	}
	found, err := model.Query[models.Workspace]().WhereIn("id", ids).Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list workspaces: %w", err)
	}
	byID := make(map[int64]models.Workspace, len(found))
	for _, workspace := range found {
		byID[workspace.ID] = workspace
	}

	memberships := make([]Membership, 0, len(members))
	for _, member := range members {
		// Missing when it was deleted between the two queries.
		if workspace, ok := byID[member.WorkspaceID]; ok {
			memberships = append(memberships, Membership{
				WorkspaceID: workspace.ID, UserID: userID, Name: workspace.Name, AccentColor: workspace.AccentColor,
				LogoColor: workspace.LogoColor, LogoURL: workspace.LogoURL(), Role: member.Role,
				Position:                PositionOf(ctx, member.Role, value(member.Position)),
				Responsibilities:        value(member.Responsibilities),
				ParticipatesInOperation: member.ParticipatesInOperation,
			})
		}
	}

	return memberships, nil
}

// In returns the membership in one workspace, or nil.
func In(memberships []Membership, workspaceID int64) *Membership {
	for i := range memberships {
		if memberships[i].WorkspaceID == workspaceID {
			return &memberships[i]
		}
	}

	return nil
}

// choose returns the membership in the preferred workspace, or the oldest one
// when the user is not a member of it, or nil when they have none.
//
// The preference is only a request: the answer always comes from a membership
// row of this user.
func choose(memberships []Membership, preferred int64) *Membership {
	if membership := In(memberships, preferred); membership != nil || len(memberships) == 0 {
		return membership
	}

	return &memberships[0]
}

// Belongs reports whether the user is a member of the workspace.
func Belongs(ctx context.Context, userID, workspaceID int64) (bool, error) {
	belongs, err := model.Query[models.WorkspaceMember]().
		Where("workspace_id", "=", workspaceID).
		Where("user_id", "=", userID).
		Exists(ctx)
	if err != nil {
		return false, fmt.Errorf("find membership: %w", err)
	}

	return belongs, nil
}

// MemberOf returns the id of the person's place in the workspace, which is how
// the team knows them, or zero when they left it.
func MemberOf(ctx context.Context, membership Membership) (int64, error) {
	member, err := membersOf(membership.WorkspaceID).Where("user_id", "=", membership.UserID).First(ctx)
	if db.IsNotFound(err) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("find member: %w", err)
	}

	return member.ID, nil
}
