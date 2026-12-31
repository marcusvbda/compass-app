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
	Name        string
	AccentColor string
	Role        models.Role
}

// Find returns the user's membership in the preferred workspace, or their
// oldest one when they are not a member of it, or nil when they have none.
//
// The preference is only a request: the answer always comes from a membership
// row of this user.
func Find(ctx context.Context, userID, preferred int64) (*Membership, error) {
	member, found, err := first(ctx, model.Query[models.WorkspaceMember]().
		Where("user_id", "=", userID).
		Where("workspace_id", "=", preferred))
	if err == nil && !found {
		member, found, err = first(ctx, model.Query[models.WorkspaceMember]().
			Where("user_id", "=", userID).
			OrderBy("created_at").
			OrderBy("id"))
	}
	if err != nil || !found {
		return nil, err
	}

	workspace, err := model.Find[models.Workspace](ctx, member.WorkspaceID)
	if err != nil {
		return nil, fmt.Errorf("find workspace: %w", err)
	}

	return &Membership{
		WorkspaceID: workspace.ID, Name: workspace.Name, AccentColor: workspace.AccentColor, Role: member.Role,
	}, nil
}

func first(ctx context.Context, query *model.Builder[models.WorkspaceMember]) (models.WorkspaceMember, bool, error) {
	member, err := query.First(ctx)
	if db.IsNotFound(err) {
		return member, false, nil
	}
	if err != nil {
		return member, false, fmt.Errorf("find membership: %w", err)
	}

	return member, true, nil
}
