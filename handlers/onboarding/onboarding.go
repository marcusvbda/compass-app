// Package onboarding serves the first-workspace wizard.
package onboarding

import (
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/web"
)

// Show renders the wizard. It keeps its answers in the browser and saves nothing
// until the last step exists.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.onboarding")})

	return inertia.Render("Onboarding")
}
