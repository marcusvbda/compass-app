// Package routes declares the application's HTTP routes and channels.
package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/home"
)

// Web declares the session and CSRF protected routes.
func Web(route *routing.Router, _ *config.Config) {
	route.Get("/", home.Show).Name("home")

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
