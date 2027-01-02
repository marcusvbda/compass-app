// Package planduration corrects how long the tasks of a plan that does not fit
// take.
package planduration

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/meetings/talk"
	"app/meetings"
	"app/services"
)

// form is the workdays of each task that changes, by its key.
type form struct {
	Days map[string]int `json:"days"`
}

// Rules implements the validation of the durations. The plan checks each of them.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Days, rule.Required, rule.Max(meetings.MaxTasks)))
}

// Update saves the durations together, and the count is made again once.
func Update(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	version, err := talk.Number(r, "plan")
	if err != nil {
		return talk.Refuse(r, err)
	}
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	if err := services.From(r).Meetings.Correct(r, by, meeting, version, input.Days); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
