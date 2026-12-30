// Package notice serves the "check your inbox" screen of a sign-up.
package notice

import (
	"math"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"

	"app/accounts"
	"app/models"
)

// Show renders the screen with the address masked.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.verify_email")})
	email := accounts.PendingEmail(r)
	if user := models.CurrentUser(r); user != nil {
		if user.HasVerifiedEmail() {
			return web.RedirectRoute("home")
		}
		email = user.Email
	}

	return inertia.Render("Auth/VerifyNotice", inertia.Props{
		"email":      accounts.Mask(email),
		"retryAfter": int(math.Ceil(accounts.ResendWait(r).Seconds())),
	})
}
