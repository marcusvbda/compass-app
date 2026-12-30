// Package passwordupdated serves the screen shown after a password reset.
package passwordupdated

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"
)

// Show renders the screen.
func Show(*web.Request) *web.Response {
	return inertia.Render("Auth/PasswordUpdated")
}
