// Package member changes the role of someone who joined and what they do in the
// team, or removes them from it.
package member

import (
	"errors"
	"net/http"

	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/forms"
	"app/models"
	"app/workspaces"
)

type form struct {
	forms.TeamRole
}

// Rules implements the validation of the role. The name is the account's, which
// only its owner changes.
func (f *form) Rules() validation.Rules {
	return validation.For(f, f.TeamRole.Fields()...)
}

// Update saves the person's role, position, and responsibilities.
func Update(r *web.Request) *web.Response {
	id, err := r.PathInt("member")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	err = workspaces.UpdateMember(r, *workspaces.Current(r.Context()), int64(id), workspaces.TeamRole{
		Role: models.Role(input.Role), Position: input.Position, Responsibilities: input.Responsibilities,
	}, audit.OriginOf(r))
	if errors.Is(err, workspaces.ErrNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if errors.Is(err, workspaces.ErrForbidden) {
		return web.Abort(http.StatusForbidden)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}

// Destroy removes the person from the workspace.
func Destroy(r *web.Request) *web.Response {
	id, err := r.PathInt("member")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	err = workspaces.RemoveMember(r, *workspaces.Current(r.Context()), int64(id), audit.OriginOf(r))
	if errors.Is(err, workspaces.ErrNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
