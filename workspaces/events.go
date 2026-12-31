package workspaces

import (
	"context"
	"log/slog"
	"strconv"

	"go.laravel.com/broadcast"
	"go.laravel.com/event"
)

// SetupChannel is the private channel of a workspace's setup. Its route pattern
// is in routes/channels.go.
func SetupChannel(workspaceID int64) string {
	return "workspaces." + strconv.FormatInt(workspaceID, 10) + ".setup"
}

// SetupChanged tells the owner's browser that the work of setting up, or the
// team, changed. It carries only the workspace: the page reads the rest itself.
type SetupChanged struct {
	WorkspaceID int64 `json:"workspace_id"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e SetupChanged) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{broadcast.Private(SetupChannel(e.WorkspaceID))}
}

// BroadcastQueue puts these ahead of the emails in the worker's order.
func (SetupChanged) BroadcastQueue() (connection, queue string) {
	return "", "broadcasts"
}

// NotifySetup dispatches [SetupChanged]. A failure is only logged: the change
// is saved, and failing its caller, such as a job that already sent an email,
// would repeat the work.
func NotifySetup(ctx context.Context, workspaceID int64) {
	if err := event.Dispatch(ctx, SetupChanged{WorkspaceID: workspaceID}); err != nil {
		slog.WarnContext(ctx, "setup change not broadcast", "workspace_id", workspaceID, "error", err)
	}
}
