// Package maestro serves the settings of the workspace's maestro.
package maestro

import (
	"errors"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/handlers/forms"
	"app/maestros"
	"app/workspaces"
)

type form struct {
	forms.Maestro
}

// Rules implements the validation of the maestro.
func (f *form) Rules() validation.Rules {
	return validation.For(f, f.Maestro.Fields()...)
}

// Edit shows the maestro as it is.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})

	found, err := maestros.Find(r, workspaces.Current(r.Context()).WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Maestro", inertia.Props{"maestro": maestros.ProfileOf(found)})
}

// Update saves the maestro. A new drawing is stored by a job.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	settings, refused := input.Maestro.Settings(r)
	if refused != nil {
		return refused
	}

	staged, err := maestros.Save(r, workspaces.Current(r.Context()).WorkspaceID, settings)
	if errors.Is(err, maestros.ErrNoDrawing) {
		return web.Invalid("drawing", lang.Get(r, "onboarding.drawing"))
	}
	if err != nil {
		maestros.Discard(r, staged)

		return web.Fail(err)
	}

	return web.NoContent()
}
