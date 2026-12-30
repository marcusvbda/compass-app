// Package health answers the checks of load balancers and monitors.
package health

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/web"
)

const readyTimeout = 2 * time.Second

// Ready reports whether the application can reach its database. /up only says
// the process is running.
func Ready(r *web.Request) *web.Response {
	ctx, cancel := context.WithTimeout(r, readyTimeout)
	defer cancel()

	if _, err := db.Exec(ctx, "select 1"); err != nil {
		slog.ErrorContext(r, "Database is not reachable.", "error", err)

		return web.JSON(map[string]string{"status": "unavailable"}).WithStatus(http.StatusServiceUnavailable)
	}

	return web.JSON(map[string]string{"status": "ok"})
}
