package routes

import (
	"go.laravel.com/config"
	"go.laravel.com/routing"

	"app/handlers/health"
)

// Bare declares routes without sessions or CSRF protection.
func Bare(route *routing.Router, _ *config.Config) {
	route.Get("/ready", health.Ready).Name("ready")
}
