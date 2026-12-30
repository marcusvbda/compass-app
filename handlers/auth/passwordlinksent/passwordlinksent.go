// Package passwordlinksent serves the screen shown after asking for a link.
package passwordlinksent

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"
)

// Show renders the screen.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.forgot_password")})

	return inertia.Render("Auth/ForgotPasswordSent")
}
