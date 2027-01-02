// Package answer takes the answer to what the maestro asked.
package answer

import (
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/handlers/meetings/talk"
	"app/services"
)

type form struct{ talk.Answer }

// Rules implements the validation of the answer.
func (f *form) Rules() validation.Rules { return validation.For(f, f.Fields()...) }

// Store answers the turn of the address, when it is still the one that waits.
func Store(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	turn, err := talk.Number(r, "turn")
	if err != nil {
		return talk.Refuse(r, err)
	}
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	given, err := input.Given()
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Answer(r, by, meeting, turn, given); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
