// Package rejection ends a meeting whose plan a person does not want.
package rejection

import (
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/meetings/talk"
	"app/services"
)

// Store rejects the plan. Nothing is made, and what was said stays as history.
func Store(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Reject(r, by, meeting, audit.OriginOf(r)); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
