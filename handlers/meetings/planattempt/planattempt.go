// Package planattempt asks the maestro again for a change to the plan that failed.
package planattempt

import (
	"go.laravel.com/web"

	"app/handlers/meetings/talk"
	"app/services"
)

// Store asks for the same change again.
func Store(r *web.Request) *web.Response {
	by, meeting, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Redraw(r, by, meeting); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
