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

// SetupChanged tells the browsers of who runs the workspace that the work of
// setting up, or the team, changed. It carries only the workspace: the page reads
// the rest itself.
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

// MemberChannel is the private channel of one person's place in a workspace.
// Its route pattern is in routes/channels.go.
func MemberChannel(workspaceID, userID int64) string {
	return "workspaces." + strconv.FormatInt(workspaceID, 10) + ".members." + strconv.FormatInt(userID, 10)
}

// MembershipEnded tells the open pages of a removed person to leave the
// workspace. The server refuses them already.
type MembershipEnded struct {
	WorkspaceID int64 `json:"workspace_id"`
	UserID      int64 `json:"-"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e MembershipEnded) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{broadcast.Private(MemberChannel(e.WorkspaceID, e.UserID))}
}

// BroadcastQueue puts these ahead of the emails in the worker's order.
func (MembershipEnded) BroadcastQueue() (connection, queue string) {
	return "", "broadcasts"
}

// notifyMembershipEnded only logs a failure: the person is out either way.
func notifyMembershipEnded(ctx context.Context, workspaceID, userID int64) {
	if err := event.Dispatch(ctx, MembershipEnded{WorkspaceID: workspaceID, UserID: userID}); err != nil {
		slog.WarnContext(ctx, "removal not broadcast", "workspace_id", workspaceID, "error", err)
	}
}

// MembershipChanged tells the open pages of a person that what they may do in the
// workspace changed. The server applies it already.
type MembershipChanged struct {
	WorkspaceID int64 `json:"workspace_id"`
	UserID      int64 `json:"-"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e MembershipChanged) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{broadcast.Private(MemberChannel(e.WorkspaceID, e.UserID))}
}

// BroadcastQueue puts these ahead of the emails in the worker's order.
func (MembershipChanged) BroadcastQueue() (connection, queue string) {
	return "", "broadcasts"
}

// notifyMembershipChanged only logs a failure: the role is another either way.
func notifyMembershipChanged(ctx context.Context, workspaceID, userID int64) {
	if err := event.Dispatch(ctx, MembershipChanged{WorkspaceID: workspaceID, UserID: userID}); err != nil {
		slog.WarnContext(ctx, "role change not broadcast", "workspace_id", workspaceID, "error", err)
	}
}
