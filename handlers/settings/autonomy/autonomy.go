// Package autonomy serves the setting of how far the maestro goes on its own.
package autonomy

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/forms"
	"app/maestros"
	"app/workspaces"
)

type form struct {
	Autonomy string `json:"autonomy"`
}

// Rules implements the validation of the level.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Autonomy, forms.AutonomyRules()...))
}

// Edit shows the level chosen.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})

	found, err := maestros.Find(r, workspaces.Current(r.Context()).WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Autonomy", inertia.Props{"maestro": maestros.ProfileOf(found)})
}

// Update saves the level.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	if err := maestros.SetAutonomy(r, workspaces.Current(r.Context()).WorkspaceID, input.Autonomy); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
