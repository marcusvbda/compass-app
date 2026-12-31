// Package invitation serves the page an invitation's link opens.
package invitation

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"

	"app/invitations"
	"app/models"
)

// Show says what the link can do for whoever opened it. It changes nothing.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.invitation")})
	token := r.PathValue("token")

	offer, err := invitations.Inspect(r, token, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}
	if offer.State == invitations.StateLogin {
		// Signing in brings the person back here.
		r.Session().Put("url.intended", r.FullURL())
	}

	return inertia.Render("Auth/Invitation", inertia.Props{"offer": offer, "token": token})
}
