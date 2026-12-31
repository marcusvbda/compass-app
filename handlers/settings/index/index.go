// Package index sends a person to the first section of the settings they may use.
package index

import (
	"go.laravel.com/web"

	"app/models"
	"app/workspaces"
)

// Show redirects an owner to the workspace, and anyone else to their account.
func Show(r *web.Request) *web.Response {
	if workspaces.Current(r.Context()).Role == models.RoleOwner {
		return web.RedirectRoute("settings.workspace")
	}

	return web.RedirectRoute("settings.account")
}
