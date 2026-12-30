// Package home serves the application's landing page.
package home

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"
)

// Show renders the home page.
func Show(*web.Request) *web.Response {
	return inertia.Render("Home")
}
