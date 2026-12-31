package workspaces

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
	"app/photos"
)

// ErrNotFound reports a record the workspace does not have, whether or not
// another one does.
var ErrNotFound = errors.New("not found in this workspace")

// Person is a member of a workspace and what they do in its team.
type Person struct {
	ID               int64       `json:"id"`
	Name             string      `json:"name"`
	Email            string      `json:"email"`
	Role             models.Role `json:"role"`
	Position         string      `json:"position"`
	Responsibilities string      `json:"responsibilities"`
	AvatarColor      *string     `json:"avatarColor"`
	AvatarURL        *string     `json:"avatarUrl"`
}

// Get returns the workspace.
func Get(ctx context.Context, workspaceID int64) (models.Workspace, error) {
	workspace, err := model.Find[models.Workspace](ctx, workspaceID)
	if err != nil {
		return models.Workspace{}, fmt.Errorf("find workspace: %w", err)
	}

	return workspace, nil
}

// Update changes how the workspace looks and what is known about it.
func Update(
	ctx context.Context, workspaceID, actorID int64, details Details, logo photos.Change, origin audit.Origin,
) error {
	return logo.Save(ctx, logoDirectory(workspaceID), func(ctx context.Context, path *string, changed bool) (*string, error) {
		// Locked, so that of two changes at once each removes what it replaced.
		workspace, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).LockForUpdate().First(ctx)
		if err != nil {
			return nil, fmt.Errorf("find workspace: %w", err)
		}

		values := db.Values{
			"name":         details.Name,
			"accent_color": details.AccentColor,
			"about":        optional(details.About),
			"logo_color":   details.LogoColor,
		}
		var unused *string
		if changed {
			values["logo_path"] = path
			unused = workspace.LogoPath
		}
		if _, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).Update(ctx, values); err != nil {
			return nil, fmt.Errorf("update workspace: %w", err)
		}

		return unused, audit.Record(ctx, audit.Event{
			Action: audit.WorkspaceUpdated, Result: models.AuditSuccess,
			ActorUserID: actorID, WorkspaceID: workspaceID, Origin: origin,
		})
	})
}

// SetTaskVisibility decides who sees the tasks of the team.
func SetTaskVisibility(ctx context.Context, workspaceID int64, visibility models.TaskVisibility) error {
	_, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).
		Update(ctx, db.Values{"task_visibility": visibility})
	if err != nil {
		return fmt.Errorf("update task visibility: %w", err)
	}

	return nil
}

// Members returns everyone in the workspace but its owner, oldest first.
func Members(ctx context.Context, workspaceID int64) ([]Person, error) {
	members, err := model.Query[models.WorkspaceMember]().
		Where("workspace_id", "=", workspaceID).
		Where("role", "!=", models.RoleOwner).
		OrderBy("created_at").
		OrderBy("id").
		Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list members: %w", err)
	}

	ids := make([]int64, len(members))
	for i, member := range members {
		ids[i] = member.UserID
	}
	users := map[int64]models.User{}
	if len(ids) > 0 {
		found, err := model.Query[models.User]().WhereIn("id", ids).Get(ctx)
		if err != nil {
			return nil, fmt.Errorf("list member accounts: %w", err)
		}
		for _, user := range found {
			users[user.ID] = user
		}
	}

	people := make([]Person, len(members))
	for i, member := range members {
		user := users[member.UserID]
		people[i] = Person{
			ID: member.ID, Name: user.Name, Email: user.Email, Role: member.Role,
			Position: value(member.Position), Responsibilities: value(member.Responsibilities),
			AvatarColor: user.AvatarColor, AvatarURL: user.AvatarURL(),
		}
	}

	return people, nil
}

// TeamRole is what a member does in the team.
type TeamRole struct {
	Position         string
	Responsibilities string
}

// UpdateMember changes what a member does in the team. The owner is not one of
// the people this reaches.
func UpdateMember(ctx context.Context, workspaceID, actorID, memberID int64, role TeamRole, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		updated, err := model.Query[models.WorkspaceMember]().
			Where("workspace_id", "=", workspaceID).
			Where("id", "=", memberID).
			Where("role", "!=", models.RoleOwner).
			Update(ctx, db.Values{
				"position": optional(role.Position), "responsibilities": optional(role.Responsibilities),
			})
		if err != nil {
			return fmt.Errorf("update member: %w", err)
		}
		if updated == 0 {
			return ErrNotFound
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.MemberUpdated, Result: models.AuditSuccess,
			ActorUserID: actorID, WorkspaceID: workspaceID, Origin: origin,
		})
	})
}

// RemoveMember ends a person's place in the workspace. Their account, and their
// place in any other, stay as they are. The owner is not one of the people this
// reaches.
func RemoveMember(ctx context.Context, workspaceID, actorID, memberID int64, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		member, err := model.Query[models.WorkspaceMember]().
			Where("workspace_id", "=", workspaceID).
			Where("id", "=", memberID).
			Where("role", "!=", models.RoleOwner).
			LockForUpdate().
			First(ctx)
		if db.IsNotFound(err) {
			return ErrNotFound
		}
		if err != nil {
			return fmt.Errorf("find member: %w", err)
		}

		_, err = model.Query[models.WorkspaceMember]().
			Where("workspace_id", "=", workspaceID).
			Where("id", "=", member.ID).
			Delete(ctx)
		if err != nil {
			return fmt.Errorf("remove member: %w", err)
		}
		err = audit.Record(ctx, audit.Event{
			Action: audit.MemberRemoved, Result: models.AuditSuccess,
			ActorUserID: actorID, SubjectUserID: member.UserID, WorkspaceID: workspaceID, Origin: origin,
		})
		if err != nil {
			return err
		}

		// Both wait for the commit.
		notifyMembershipEnded(ctx, workspaceID, member.UserID)
		NotifySetup(ctx, workspaceID)

		return nil
	})
}

func value(pointer *string) string {
	if pointer == nil {
		return ""
	}

	return *pointer
}
