package projects

import (
	"context"
	"fmt"
	"log/slog"

	"go.laravel.com/broadcast"
	"go.laravel.com/db"
	"go.laravel.com/event"

	"app/models"
	"app/workspaces"
)

// Changed tells whoever has the list of projects open to read it again. It says
// nothing of the project: each page reads only what its person may see.
type Changed struct {
	WorkspaceID int64 `json:"-"`
	// Operators are the accounts of those who work in the project and do not run the
	// workspace. Nobody else hears that something happened.
	Operators []int64 `json:"-"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e Changed) BroadcastOn() []broadcast.Channel {
	channels := []broadcast.Channel{broadcast.Private(workspaces.SetupChannel(e.WorkspaceID))}
	for _, user := range e.Operators {
		channels = append(channels, broadcast.Private(workspaces.MemberChannel(e.WorkspaceID, user)))
	}

	return channels
}

// BroadcastAs names the event for the browser.
func (Changed) BroadcastAs() string { return "ProjectsChanged" }

// BroadcastQueue puts these ahead of the emails in the worker's order.
func (Changed) BroadcastQueue() (connection, queue string) { return "", "broadcasts" }

// notify dispatches [Changed] for a project, once the transaction commits. A
// dispatch that fails is only logged: the project is saved.
func notify(ctx context.Context, workspaceID, projectID int64) error {
	operators, err := db.Table("workspace_members").Where("workspace_id", "=", workspaceID).Where("role", "=", models.RoleOperator).
		WhereExists(db.Table("tasks").SelectRaw("1").Where("tasks.workspace_id", "=", workspaceID).
			Where("tasks.project_id", "=", projectID).WhereColumn("tasks.member_id", "=", "workspace_members.id")).
		OrderBy("user_id").Select("user_id").Get[int64](ctx)
	if err != nil {
		return fmt.Errorf("list who works in the project: %w", err)
	}
	if err := event.Dispatch(ctx, Changed{WorkspaceID: workspaceID, Operators: operators}); err != nil {
		slog.WarnContext(ctx, "project change not broadcast", "workspace_id", workspaceID, "project_id", projectID, "error", err)
	}

	return nil
}
