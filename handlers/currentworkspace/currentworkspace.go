// Package currentworkspace changes which of their workspaces a person works in.
package currentworkspace

import (
	"net/http"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/workspaces"
)

type form struct {
	WorkspaceID int64 `json:"workspace_id"`
}

// Rules implements the validation of the choice.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.WorkspaceID, rule.Required))
}

// Update enters another workspace. One the person is not in answers as one that
// does not exist.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	if workspaces.In(workspaces.All(r.Context()), input.WorkspaceID) == nil {
		return web.Abort(http.StatusNotFound)
	}
	workspaces.Enter(r, input.WorkspaceID)

	return web.NoContent()
}
