// Package projects serves the projects of a workspace, of which there are none yet.
package projects

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/aiwork"
	"app/maestros"
	"app/meetings"
	"app/workspaces"
)

// Index renders the projects of the workspace. The person's role is in the shared
// workspace. Only who runs the workspace starts a project with the maestro, so
// only they are sent its name, and the meetings they left open.
func Index(r *web.Request) *web.Response {
	membership := workspaces.Current(r.Context())
	props := inertia.Props{}
	if membership.Role.Manages() {
		maestro, err := maestros.Find(r, membership.WorkspaceID)
		if err != nil {
			return web.Fail(err)
		}
		open, err := meetings.Open(r, membership.WorkspaceID, membership.UserID)
		if err != nil {
			return web.Fail(err)
		}
		props["maestroName"] = maestro.Name
		props["meetings"] = open
		props["dictation"] = aiwork.Hears(r)
	}

	return inertia.Render("Projects", props)
}
