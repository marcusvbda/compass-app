// Package avatar serves a person's photo.
package avatar

import (
	"errors"
	"net/http"
	"time"

	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/accounts"
	"app/models"
	"app/workspaces"
)

// Show sends whoever may see the photo to a short-lived address of it.
func Show(r *web.Request) *web.Response {
	id, err := r.PathInt("user")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}
	workspaceID := int64(0)
	if current := workspaces.Current(r.Context()); current != nil {
		workspaceID = current.WorkspaceID
	}

	path, err := accounts.PhotoPath(r, models.CurrentUser(r).ID, workspaceID, int64(id))
	if errors.Is(err, accounts.ErrNoPhoto) {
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
