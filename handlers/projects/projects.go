// Package projects serves the projects of a workspace, of which there are none yet.
package projects

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/maestros"
	"app/models"
	"app/workspaces"
)

// Index renders the projects of an owner or an operator, whose role is in the
// shared workspace. Only the owner starts one with the maestro, so only they
// are sent its name.
func Index(r *web.Request) *web.Response {
	membership := workspaces.Current(r.Context())
	props := inertia.Props{}
	if membership.Role == models.RoleOwner {
		maestro, err := maestros.Find(r, membership.WorkspaceID)
		if err != nil {
			return web.Fail(err)
		}
		props["maestroName"] = maestro.Name
	}

	return inertia.Render("Projects", props)
}
