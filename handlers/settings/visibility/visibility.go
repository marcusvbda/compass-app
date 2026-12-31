// Package visibility saves who sees the tasks of the team.
package visibility

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
	"app/workspaces"
)

type form struct {
	Visibility string `json:"visibility"`
}

// Rules implements the validation of the choice.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Visibility, rule.Required, rule.In("own", "all")))
}

// Update saves the choice.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	workspaceID := workspaces.Current(r.Context()).WorkspaceID
	if err := workspaces.SetTaskVisibility(r, workspaceID, models.TaskVisibility(input.Visibility)); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
