// Package passwordlinksent serves the screen shown after asking for a link.
package passwordlinksent

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"
)

// Show renders the screen.
func Show(*web.Request) *web.Response {
	return inertia.Render("Auth/ForgotPasswordSent")
}
