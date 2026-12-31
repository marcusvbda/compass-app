// Package workspace serves the settings of the workspace itself.
package workspace

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/forms"
	"app/maestros"
	"app/models"
	"app/workspaces"
)

type form struct {
	forms.Workspace
}

// Rules implements the validation of the workspace.
func (f *form) Rules() validation.Rules {
	return validation.For(f, f.Workspace.Fields()...)
}

// Edit shows the workspace as it is.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})

	workspace, err := workspaces.Get(r, workspaces.Current(r.Context()).WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}
	about := ""
	if workspace.About != nil {
		about = *workspace.About
	}
	maestro, err := maestros.Find(r, workspace.ID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Workspace", inertia.Props{
		"settings": map[string]any{"name": workspace.Name, "color": workspace.AccentColor, "about": about},
		// The preview beside the form.
		"maestro": maestros.ProfileOf(maestro),
	})
}

// Update saves the workspace.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	err = workspaces.Update(r, workspaces.Current(r.Context()).WorkspaceID, models.CurrentUser(r).ID,
		input.Workspace.Details(), audit.OriginOf(r))
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
