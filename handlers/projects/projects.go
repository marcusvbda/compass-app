// Package projects serves the projects of a workspace, and the board of each.
package projects

import (
	"context"
	"errors"
	"net/http"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/aiwork"
	"app/maestros"
	"app/portfolio"
	"app/projects"
	"app/workspaces"
)

// asked is what the address asks of the list.
type asked struct {
	Search string `json:"search"`
	View   string `json:"view"`
	Person int64  `json:"person"`
	// Loaded is how much a page that is read again already had.
	Loaded int `json:"loaded"`
}

// Index renders what the workspace is working on, as far as the person may see. The
// person's role is in the shared workspace. Only who runs the workspace starts a
// project with the maestro, so only they are sent its name.
func Index(r *web.Request) *web.Response {
	membership := workspaces.Current(r.Context())
	var input asked
	if err := r.QueryInto(&input); err != nil {
		return web.Fail(err)
	}
	desk, err := portfolio.Open(r, *membership, portfolio.NewFilters(input.Search, input.View, input.Person))
	if err != nil {
		return web.Fail(err)
	}
	page := r.Page(portfolio.PageSize)
	if page.Cursor.IsZero() {
		page.Size = min(max(input.Loaded, portfolio.PageSize), portfolio.MaxRefresh)
	}
	rows := func(ctx context.Context) (any, error) { return desk.Rows(ctx, page) }
	props := inertia.Props{
		"projects": inertia.Merge(inertia.Func(rows)).AppendAt("data").MatchOn("data.key"),
		"counts":   inertia.Lazy(desk.Counts),
		"people":   inertia.Lazy(desk.People),
		"filters":  desk.Filters(),
		"today":    desk.Today(),
	}
	if membership.Role.Manages() {
		maestro, err := maestros.Find(r, membership.WorkspaceID)
		if err != nil {
			return web.Fail(err)
		}
		props["maestroName"] = maestro.Name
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
