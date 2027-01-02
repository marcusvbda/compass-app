// Package stage corrects how long the maestro thinks a stage takes.
package stage

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/deadlines"
	"app/handlers/meetings/talk"
	"app/services"
)

type form struct {
	Days int `json:"days"`
}

// Rules implements the validation of the duration.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Days, rule.Between(1, deadlines.MaxDays)))
}

// Update saves the duration, in workdays, and the count is made again.
func Update(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	err = services.From(r).Meetings.Estimate(r, by, meeting, r.PathValue("stage"), input.Days)
	if err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
