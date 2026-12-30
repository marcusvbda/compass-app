// Package continuation sends a user who just signed in where they were going.
package continuation

import (
	"go.laravel.com/auth"
	"go.laravel.com/web"
)

// Show redirects to the page that required signing in, or home.
func Show(*web.Request) *web.Response {
	return auth.RedirectIntendedRoute("home")
}
