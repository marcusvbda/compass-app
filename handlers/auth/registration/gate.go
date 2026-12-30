package registration

import (
	"net/http"

	"go.laravel.com/web"

	"app/services"
)

// Gate answers 404 to a sign-up sent while public registration is closed.
//
// It runs first in the web group, so that a request without a CSRF token gets
// the same answer as any other. The screen is refused by [Create], where the
// application's own error page can be rendered.
type Gate struct{}

// Handle implements [web.Middleware].
func (Gate) Handle(r *web.Request, next web.Next) *web.Response {
	if r.RouteIs("register.store") && !services.From(r).Accounts.SignUpOpen() {
		return web.Abort(http.StatusNotFound)
	}

	return next(r)
}
