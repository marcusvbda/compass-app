// Package approval turns the plan a person saw into a project.
package approval

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/meetings/talk"
	"app/services"
)

type form struct {
	Plan int64 `json:"plan"`
	// Seal is of the plan as it was on the screen.
	Seal string `json:"seal"`
}

// Rules implements the validation of what is approved.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Plan, rule.Required), rule.Field(&f.Seal, rule.Required, rule.Max(64)))
}

// Store approves the plan and returns its project. Approving again returns the
// same one.
func Store(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	project, err := services.From(r).Meetings.Approve(r, by, meeting, input.Plan, input.Seal, audit.OriginOf(r))
	if err != nil {
		return talk.Refuse(r, err)
	}

	return web.JSON(map[string]int64{"project": project})
}
