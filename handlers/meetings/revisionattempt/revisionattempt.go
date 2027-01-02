// Package revisionattempt asks the maestro again what a change would do.
package revisionattempt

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
	revision, err := talk.Number(r, "revision")
	if err != nil {
		return talk.Refuse(r, err)
	}
	if err := services.From(r).Meetings.Reconsider(r, by, meeting, revision); err != nil {
		return talk.Refuse(r, err)
	}

	return web.NoContent()
}
