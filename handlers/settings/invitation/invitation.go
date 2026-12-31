// Package invitation invites people from the settings, and changes or revokes
// an invitation not accepted yet.
package invitation

import (
	"errors"
	"net/http"
	"strconv"

	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/forms"
	"app/invitations"
	"app/models"
	"app/services"
	"app/workspaces"
)

type update struct {
	Name string `json:"name"`
	forms.Role
}

// Rules implements the validation of a change.
func (f *update) Rules() validation.Rules {
	return validation.For(f, append(f.Role.Fields(), forms.NameField(&f.Name))...)
}

// Store invites one person.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[forms.Invitee]()
	if err != nil {
		return web.Fail(err)
	}

	err = services.From(r).Invitations.Invite(r, workspaces.Current(r.Context()).WorkspaceID,
		models.CurrentUser(r).ID, []invitations.Person{input.Person()}, audit.OriginOf(r))
	switch {
	case errors.Is(err, invitations.ErrFull):
		return web.Invalid("email", lang.Get(r, "team.full", "max", strconv.Itoa(invitations.MaxPeople)))
	case errors.Is(err, invitations.ErrOwnEmail):
		return web.Invalid("email", lang.Get(r, "team.own_email"))
	case errors.Is(err, invitations.ErrRepeated):
		return web.Invalid("email", lang.Get(r, "team.repeated"))
	case err != nil:
		return web.Fail(err)
	}

	return web.NoContent().WithStatus(http.StatusCreated)
}

// Update changes what a pending invitation says of the person.
func Update(r *web.Request) *web.Response {
	id, err := r.PathInt("invitation")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}
	input, err := r.Validate[update]()
	if err != nil {
		return web.Fail(err)
	}

	err = invitations.Update(r, workspaces.Current(r.Context()).WorkspaceID, int64(id), invitations.Person{
		Name: input.Name, Position: input.Position, Responsibilities: input.Responsibilities,
	})
	if errors.Is(err, workspaces.ErrNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}

// Destroy revokes a pending invitation.
func Destroy(r *web.Request) *web.Response {
	id, err := r.PathInt("invitation")
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	err = invitations.Revoke(r, workspaces.Current(r.Context()).WorkspaceID, int64(id),
		models.CurrentUser(r).ID, audit.OriginOf(r))
	if errors.Is(err, workspaces.ErrNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
