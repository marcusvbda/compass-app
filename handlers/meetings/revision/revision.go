// Package revision changes an earlier answer: first what it would do, and then
// the change, only if the person confirms it.
package revision

import (
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/handlers/meetings/talk"
	"app/services"
)

type form struct {
	talk.Answer
	// Turn is whose answer changes, or zero for the goal itself.
	Turn int64 `json:"turn"`
}

// Rules implements the validation of the new answer.
func (f *form) Rules() validation.Rules { return validation.For(f, f.Fields()...) }

// Store asks what a change would do. Nothing changes yet.
func Store(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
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
	if err := services.From(r).Meetings.Consider(r, by, meeting, input.Turn, given); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}

// Update makes the change that the person saw.
func Update(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	revision, err := talk.Number(r, "revision")
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Confirm(r, by, meeting, revision); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}

// Destroy leaves everything as it was.
func Destroy(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Leave(r, by, meeting); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
