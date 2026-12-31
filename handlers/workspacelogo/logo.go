// Package workspacelogo serves a workspace's logo.
package workspacelogo

import (
	"errors"
	"net/http"
	"time"

	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/models"
	"app/workspaces"
)

// Show sends a member of the workspace to a short-lived address of its logo.
func Show(r *web.Request) *web.Response {
	id, err := r.PathInt("workspace")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	path, err := workspaces.LogoPath(r, models.CurrentUser(r).ID, int64(id))
	if errors.Is(err, workspaces.ErrNoLogo) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	url, err := storage.TemporaryURL(r, path, 5*time.Minute)
	if err != nil {
		return web.Fail(err)
	}

	return web.Redirect(url).WithHeader("Cache-Control", "private, no-store")
}
