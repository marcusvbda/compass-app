// Package passwordupdated serves the screen shown after a password reset.
package passwordupdated

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"
)

// Show renders the screen.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.password_updated")})

	return inertia.Render("Auth/PasswordUpdated")
}
