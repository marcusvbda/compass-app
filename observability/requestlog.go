// Package observability writes the application's request log and keeps link
// tokens out of every log.
package observability

import (
	"context"
	"log/slog"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/web"
)

type identityKey struct{}

// identity is filled by inner middleware and read once the request is done.
type identity struct {
	userID      int64
	workspaceID int64
}

// Identify names who is making the request, for its log line.
func Identify(ctx context.Context, userID, workspaceID int64) {
	if who, ok := ctx.Value(identityKey{}).(*identity); ok {
		who.userID, who.workspaceID = userID, workspaceID
	}
}

// RequestLog writes one line per web request with the route's pattern, never
// the path typed, and no body, query, cookie, or address.
type RequestLog struct{}

// Handle implements [web.Middleware].
func (RequestLog) Handle(r *web.Request, next web.Next) *web.Response {
	started := date.Now(r)
	who := &identity{}
	r = r.WithContext(context.WithValue(r.Context(), identityKey{}, who))

	res := next(r)

	status := res.Status
	if status == 0 {
		status = 200
	}
	attrs := []any{
		"method", r.Method,
		"route", r.Route().URI,
		"status", status,
		"duration_ms", float64(date.Now(r).Sub(started).Microseconds()) / float64(time.Millisecond/time.Microsecond),
		"request_id", r.ID(),
	}
	if who.userID != 0 {
		attrs = append(attrs, "user_id", who.userID)
	}
	if who.workspaceID != 0 {
		attrs = append(attrs, "workspace_id", who.workspaceID)
	}
	slog.InfoContext(r.Context(), "request handled", attrs...)

	return res
}
