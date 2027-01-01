// Package index sends a person to the first section of the settings they may use.
package index

import (
	"go.laravel.com/web"

	"app/workspaces"
)

// Show redirects whoever runs the workspace to it, and anyone else to their
// account.
func Show(r *web.Request) *web.Response {
	if workspaces.Current(r.Context()).Role.Manages() {
		return web.RedirectRoute("settings.workspace")
	}

	return web.RedirectRoute("settings.account")
}
