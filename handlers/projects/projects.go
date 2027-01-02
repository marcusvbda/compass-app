// Package projects serves the projects of a workspace, and the board of each.
package projects

import (
	"errors"
	"net/http"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/aiwork"
	"app/maestros"
	"app/meetings"
	"app/projects"
	"app/workspaces"
)

// Index renders the projects the person may see. The person's role is in the shared
// workspace. Only who runs the workspace starts a project with the maestro, so
// only they are sent its name, and the meetings they left open.
func Index(r *web.Request) *web.Response {
	membership := workspaces.Current(r.Context())
	list, err := projects.List(r, *membership, r.Page(projects.PageSize))
	if err != nil {
		return web.Fail(err)
	}
	props := inertia.Props{"projects": inertia.Merge(list).AppendAt("data").MatchOn("data.id")}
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

// Show renders the board of a project.
func Show(r *web.Request) *web.Response {
	membership := workspaces.Current(r.Context())
	id, err := r.PathInt("project")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}
	board, err := projects.Show(r, *membership, int64(id))
	if errors.Is(err, projects.ErrNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	maestro, err := maestros.Find(r, membership.WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}
	head.Merge(r, head.Head{Title: board.Name})

	return inertia.Render("Project", inertia.Props{
		"board": board, "maestro": maestros.AppearanceOf(maestro), "dictation": aiwork.Hears(r),
	})
}
