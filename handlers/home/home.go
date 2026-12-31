// Package home serves the application's landing page.
package home

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/maestros"
	"app/workspaces"
)

// Show renders the home of an owner or an operator, whose role is in the shared
// workspace. Every member sees the maestro, but not what its owner decided.
func Show(r *web.Request) *web.Response {
	maestro, err := maestros.Find(r, workspaces.Current(r.Context()).WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Home", inertia.Props{"maestro": maestros.AppearanceOf(maestro)})
}
