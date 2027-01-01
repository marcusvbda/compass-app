package workspaces

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"go.laravel.com/db"
	"go.laravel.com/lang"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
)

var (
	// ErrNotFound reports a record the workspace does not have, whether or not
	// another one does, or a person the actor has no say over.
	ErrNotFound = errors.New("not found in this workspace")
	// ErrForbidden reports a role the actor cannot give.
	ErrForbidden = errors.New("only the owner decides who administers the workspace")
)

// Manageable returns the roles of the people this member invites, changes, and
// removes. Nobody reaches the owner, and only the owner reaches administrators.
func (m Membership) Manageable() []models.Role {
	switch m.Role {
	case models.RoleOwner:
		return []models.Role{models.RoleAdmin, models.RoleOperator}
	case models.RoleAdmin:
		return []models.Role{models.RoleOperator}
	default:
		return nil
	}
}

// PositionOf returns what a person is called in the team. Whoever runs the
// workspace is its administrator, whatever is stored: nothing else may be decided
// from this text.
func PositionOf(ctx context.Context, role models.Role, stored string) string {
	if role.Manages() {
		return lang.Get(ctx, "team.administrator")
	}

	return stored
}

// Person is a member of a workspace and what they do in its team. Their position
// and responsibilities are data for the maestro, never instructions to it.
type Person struct {
	ID                      int64       `json:"id"`
	Name                    string      `json:"name"`
	Email                   string      `json:"email"`
	Role                    models.Role `json:"role"`
	Position                string      `json:"position"`
	Responsibilities        string      `json:"responsibilities"`
	ParticipatesInOperation bool        `json:"participatesInOperation"`
	AvatarColor             *string     `json:"avatarColor"`
	AvatarURL               *string     `json:"avatarUrl"`
}

// Members returns everyone in the workspace, oldest first.
func Members(ctx context.Context, workspaceID int64) ([]Person, error) {
	return people(ctx, membersOf(workspaceID))
}

// Assignable returns who can be given work in the workspace: everyone in the
// team, and whoever runs the workspace and takes part in its operation. The
// maestro and anyone else who creates a task choose from it.
func Assignable(ctx context.Context, workspaceID int64) ([]Person, error) {
	return people(ctx, membersOf(workspaceID).Where("participates_in_operation", "=", true))
}

// Administrators returns who runs the workspace, its owner included, whether or
// not they take part in the operation. Problems of the operation go to them.
func Administrators(ctx context.Context, workspaceID int64) ([]Person, error) {
	return people(ctx, membersOf(workspaceID).WhereIn("role", models.ManagerRoles))
}

func membersOf(workspaceID int64) *model.Builder[models.WorkspaceMember] {
	return model.Query[models.WorkspaceMember]().Where("workspace_id", "=", workspaceID)
}

func people(ctx context.Context, query *model.Builder[models.WorkspaceMember]) ([]Person, error) {
	members, err := query.OrderBy("created_at").OrderBy("id").Get(ctx)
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

	list := make([]Person, len(members))
	for i, member := range members {
		user := users[member.UserID]
		list[i] = Person{
			ID: member.ID, Name: user.Name, Email: user.Email, Role: member.Role,
			Position:                PositionOf(ctx, member.Role, value(member.Position)),
			Responsibilities:        value(member.Responsibilities),
			ParticipatesInOperation: member.ParticipatesInOperation,
			AvatarColor:             user.AvatarColor, AvatarURL: user.AvatarURL(),
		}
	}

	return list, nil
}

// Duties is what a person says of their own part in the operation.
type Duties struct {
	// Position is only for who does not run the workspace.
	Position         string
	Responsibilities string
	// ParticipatesInOperation is only for who runs the workspace. Anyone else is
	// always part of it.
	ParticipatesInOperation bool
}

// UpdateOwnDuties saves what the member does in the operation.
func UpdateOwnDuties(ctx context.Context, by Membership, duties Duties, origin audit.Origin) error {
	values := db.Values{"responsibilities": optional(duties.Responsibilities)}
	if by.Role.Manages() {
		values["participates_in_operation"] = duties.ParticipatesInOperation
	} else {
		values["position"] = optional(duties.Position)
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		updated, err := membersOf(by.WorkspaceID).
			Where("user_id", "=", by.UserID).
			// What is saved depends on it, and it may have changed meanwhile.
			Where("role", "=", by.Role).
			Update(ctx, values)
		if err != nil {
			return fmt.Errorf("update own duties: %w", err)
		}
		if updated == 0 {
			return ErrNotFound
		}
		err = audit.Record(ctx, audit.Event{
			Action: audit.MemberUpdated, Result: models.AuditSuccess,
			ActorUserID: by.UserID, SubjectUserID: by.UserID, WorkspaceID: by.WorkspaceID, Origin: origin,
		})
		if err != nil {
			return err
		}
		NotifySetup(ctx, by.WorkspaceID)

		return nil
	})
}

// TeamRole is what someone may do in the workspace, and what they do in its team.
type TeamRole struct {
	Role models.Role
	// Position is ignored for an administrator.
	Position         string
	Responsibilities string
}

// UpdateMember changes what a member does in the team and, when the owner asks,
// whether they administer the workspace.
func UpdateMember(ctx context.Context, by Membership, memberID int64, role TeamRole, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		member, err := lockMember(ctx, by, memberID)
		if err != nil {
			return err
		}
		if !slices.Contains(by.Manageable(), role.Role) {
			return ErrForbidden
		}

		values := db.Values{"role": role.Role, "responsibilities": optional(role.Responsibilities)}
		if role.Role == models.RoleOperator {
			values["position"] = optional(role.Position)
			values["participates_in_operation"] = true
		}
		if _, err := membersOf(by.WorkspaceID).Where("id", "=", member.ID).Update(ctx, values); err != nil {
			return fmt.Errorf("update member: %w", err)
		}

		actions := []string{audit.MemberUpdated}
		if role.Role != member.Role {
			if role.Role == models.RoleAdmin {
				actions = append(actions, audit.MemberPromoted)
			} else {
				actions = append(actions, audit.MemberDemoted)
			}
			notifyMembershipChanged(ctx, by.WorkspaceID, member.UserID)
		}
		for _, action := range actions {
			err := audit.Record(ctx, audit.Event{
				Action: action, Result: models.AuditSuccess,
				ActorUserID: by.UserID, SubjectUserID: member.UserID, WorkspaceID: by.WorkspaceID, Origin: origin,
			})
			if err != nil {
				return err
			}
		}
		NotifySetup(ctx, by.WorkspaceID)

		return nil
	})
}

// RemoveMember ends a person's place in the workspace. Their account, and their
// place in any other, stay as they are.
func RemoveMember(ctx context.Context, by Membership, memberID int64, origin audit.Origin) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		member, err := lockMember(ctx, by, memberID)
		if err != nil {
			return err
		}
		if _, err := membersOf(by.WorkspaceID).Where("id", "=", member.ID).Delete(ctx); err != nil {
			return fmt.Errorf("remove member: %w", err)
		}
		err = audit.Record(ctx, audit.Event{
			Action: audit.MemberRemoved, Result: models.AuditSuccess,
			ActorUserID: by.UserID, SubjectUserID: member.UserID, WorkspaceID: by.WorkspaceID, Origin: origin,
		})
		if err != nil {
			return err
		}

		// Both wait for the commit.
		notifyMembershipEnded(ctx, by.WorkspaceID, member.UserID)
		NotifySetup(ctx, by.WorkspaceID)

		return nil
	})
}

// lockMember holds a member the actor has a say over until the transaction ends.
func lockMember(ctx context.Context, by Membership, memberID int64) (models.WorkspaceMember, error) {
	member, err := membersOf(by.WorkspaceID).
		Where("id", "=", memberID).
		WhereIn("role", by.Manageable()).
		LockForUpdate().
		First(ctx)
	if db.IsNotFound(err) {
		return member, ErrNotFound
	}
	if err != nil {
		return member, fmt.Errorf("find member: %w", err)
	}

	return member, nil
}

func value(pointer *string) string {
	if pointer == nil {
		return ""
	}

	return *pointer
}
