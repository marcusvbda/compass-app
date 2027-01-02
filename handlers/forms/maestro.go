package forms

import (
	"errors"
	"net/http"

	"go.laravel.com/web"

	"app/aiwork"
)

// Refused answers for a maestro that could not: the page keeps what the person
// wrote, and says why in its own words. Any other error is the server's.
func Refused(err error) *web.Response {
	var refused *aiwork.Error
	if !errors.As(err, &refused) {
		return web.Fail(err)
	}
	status := http.StatusServiceUnavailable
	if refused.Reason == aiwork.TooMany {
		status = http.StatusTooManyRequests
	}

	return web.JSON(map[string]string{"code": "maestro_unavailable", "reason": string(refused.Reason)}).WithStatus(status)
}
