// Package plan asks for the plan of a meeting, and for changes to it. A change is
// seen before it is accepted.
package plan

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/meetings/talk"
	"app/meetings"
	"app/models"
	"app/services"
)

// request asks for the first plan when it has no plan to change.
type request struct {
	Plan   int64  `json:"plan"`
	Text   string `json:"text"`
	Spoken bool   `json:"spoken"`
}

// Rules implements the validation of what the person asks for.
func (f *request) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Text, rule.When(f.Plan != 0, rule.Required), rule.Max(meetings.MaxWords)))
}

// Store asks the maestro for a version of the plan.
func Store(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	input, err := r.Validate[request]()
	if err != nil {
		return web.Fail(err)
	}
	service := services.From(r).Meetings
	if input.Plan == 0 {
		err = service.Build(r, by, meeting)
	} else {
		err = service.Adjust(r, by, meeting, input.Plan, input.Text, input.Spoken)
	}
	if err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}

// decision is a way out of a day that does not fit. Without one, the change on the
// screen is accepted.
type decision struct {
	Way *string `json:"way"`
}

// Rules implements the validation of the way out.
func (f *decision) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Way, rule.In(models.WayCut, models.WayMove)))
}

// Update takes the decision over the version on the screen.
func Update(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	version, err := talk.Number(r, "plan")
	if err != nil {
		return talk.Refuse(r, err)
	}
	input, err := r.Validate[decision]()
	if err != nil {
		return web.Fail(err)
	}
	service := services.From(r).Meetings
	if input.Way == nil {
		err = service.Accept(r, by, meeting, version)
	} else {
		err = service.Choose(r, by, meeting, version, *input.Way)
	}
	if err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}

// Destroy leaves the plan as it was.
func Destroy(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Keep(r, by, meeting); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
