// Package operation saves what the signed-in person does in the operation of the
// current workspace.
package operation

import (
	"errors"
	"net/http"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/forms"
	"app/workspaces"
)

type form struct {
	Position                string `json:"position"`
	Responsibilities        string `json:"responsibilities"`
	ParticipatesInOperation *bool  `json:"participates_in_operation"`
}

// Rules depends on who asks: someone who runs the workspace chooses whether they
// take part in the operation, and anyone else says what their position is.
func (f *form) Rules(r *web.Request) (validation.Rules, error) {
	manages := workspaces.Current(r.Context()).Role.Manages()

	return validation.For(f,
		forms.PositionField(&f.Position, manages),
		forms.ResponsibilitiesField(&f.Responsibilities),
		rule.Field(&f.ParticipatesInOperation, rule.When(manages, rule.Required), rule.When(!manages, rule.Prohibited)),
	), nil
}

// Update saves the person's own part in the operation.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	duties := workspaces.Duties{Position: input.Position, Responsibilities: input.Responsibilities}
	if input.ParticipatesInOperation != nil {
		duties.ParticipatesInOperation = *input.ParticipatesInOperation
	}
	err = workspaces.UpdateOwnDuties(r, *workspaces.Current(r.Context()), duties, audit.OriginOf(r))
	if errors.Is(err, workspaces.ErrNotFound) {
		// Their role changed, or they were removed, since the request began.
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
