package meetings

import (
	"context"
	"fmt"
	"log/slog"

	"go.laravel.com/broadcast"
	"go.laravel.com/event"
)

// Channel is the private channel of a meeting. Its route pattern is in
// routes/channels.go.
func Channel(workspaceID, meetingID int64) string {
	return fmt.Sprintf("workspaces.%d.meetings.%d", workspaceID, meetingID)
}

// Started tells the other tabs that the maestro is thinking.
type Started struct {
	WorkspaceID int64 `json:"-"`
	MeetingID   int64 `json:"meeting_id"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e Started) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{broadcast.Private(Channel(e.WorkspaceID, e.MeetingID))}
}

// BroadcastAs names the event for the browser.
func (Started) BroadcastAs() string { return "MeetingStarted" }

// BroadcastQueue puts these ahead of the emails in the worker's order.
func (Started) BroadcastQueue() (connection, queue string) { return "", "broadcasts" }

// Spoke carries what the maestro has said so far in a round. It is only for the
// eyes, until the checked turn replaces it.
type Spoke struct {
	WorkspaceID int64  `json:"-"`
	MeetingID   int64  `json:"-"`
	Round       int    `json:"round"`
	Speech      string `json:"speech"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e Spoke) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{broadcast.Private(Channel(e.WorkspaceID, e.MeetingID))}
}

// BroadcastAs names the event for the browser.
func (Spoke) BroadcastAs() string { return "MeetingSpoke" }

// BroadcastNow skips the queue: a piece of speech that waits is of no use.
func (Spoke) BroadcastNow() bool { return true }

// Ready tells the page to read the meeting again. It carries no content, which
// only the page's own request gets.
type Ready struct {
	WorkspaceID int64 `json:"-"`
	MeetingID   int64 `json:"meeting_id"`
}

// BroadcastOn implements [broadcast.ShouldBroadcast].
func (e Ready) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{broadcast.Private(Channel(e.WorkspaceID, e.MeetingID))}
}

// BroadcastAs names the event for the browser.
func (Ready) BroadcastAs() string { return "MeetingReady" }

// BroadcastNow skips the queue: the person is looking at the screen.
func (Ready) BroadcastNow() bool { return true }

// notify only logs a failure: what it tells is saved, and a page that missed it
// reads it when its connection returns.
func notify(ctx context.Context, what any) {
	if err := event.Dispatch(ctx, what); err != nil {
		slog.WarnContext(ctx, "meeting event not broadcast", "event", fmt.Sprintf("%T", what), "error", err)
	}
}
