// Package maestrodrawing serves the drawing of the workspace's maestro.
package maestrodrawing

import (
	"net/http"
	"time"

	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/maestros"
	"app/workspaces"
)

// Show sends a member of the workspace to a short-lived address of its drawing.
func Show(r *web.Request) *web.Response {
	maestro, err := maestros.Find(r, workspaces.Current(r.Context()).WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}
	if maestro.DrawingPath == nil {
		return web.Abort(http.StatusNotFound)
	}
	url, err := storage.TemporaryURL(r, *maestro.DrawingPath, 5*time.Minute)
	if err != nil {
		return web.Fail(err)
	}

	return web.Redirect(url).WithHeader("Cache-Control", "private, no-store")
}
