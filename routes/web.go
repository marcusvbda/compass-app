// Package routes declares the application's HTTP routes and channels.
package routes

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/middleware"
	"go.laravel.com/rate"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/auth/continuation"
	"app/handlers/auth/notice"
	"app/handlers/auth/notification"
	"app/handlers/auth/password"
	"app/handlers/auth/passwordlink"
	"app/handlers/auth/passwordlinksent"
	"app/handlers/auth/passwordupdated"
	"app/handlers/auth/registration"
	"app/handlers/auth/session"
	"app/handlers/auth/verification"
	"app/handlers/home"
	"app/handlers/onboarding"
	"app/workspaces"
)

// Web declares the session and CSRF protected routes.
//
// The throttles here count by network, or by user once signed in. Limits per
// email address are applied by the handlers.
func Web(route *routing.Router, _ *config.Config) {
	route.Middleware(auth.Authenticate{}, auth.RequireVerifiedEmail{}).Group(func(route *routing.Router) {
		route.Get("/continue", continuation.Show).Name("auth.continue")

		// Everything operational goes in here: it needs a workspace.
		route.Middleware(workspaces.Require{}).Group(func(route *routing.Router) {
			route.Get("/", home.Show).Name(workspaces.HomeRoute)
		})
		route.Middleware(workspaces.WithoutWorkspace{}).Group(func(route *routing.Router) {
			route.Get("/onboarding", onboarding.Show).Name(workspaces.OnboardingRoute)
		})
	})

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Post("/logout", session.Destroy).Name("logout")
	})

	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get("/login", session.Create).Name("login")
		route.Post("/login", session.Store).Name("login.store").
			Middleware(middleware.ThrottlePerMinute(20).WithBucket("login"))

		route.Get("/register", registration.Create).Name("register")
		route.Post("/register", registration.Store).Name("register.store").
			Middleware(middleware.ThrottlePerMinute(5).WithBucket("signup").WithLimits(rate.PerDay(30)))

		route.Get("/forgot-password", passwordlink.Create).Name("password.request")
		route.Post("/forgot-password", passwordlink.Store).Name("password.email").
			Middleware(middleware.ThrottlePerHour(10).WithBucket("password-email"))
		route.Get("/forgot-password/sent", passwordlinksent.Show).Name("password.sent")

		route.Get("/reset-password/{token}", password.Edit).Name("password.reset")
		route.Post("/reset-password", password.Update).Name("password.update").
			Middleware(middleware.ThrottlePerMinute(10).WithBucket("password-reset"))
		route.Get("/password-updated", passwordupdated.Show).Name("password.updated")
	})

	// Open to anyone: a signed-in, unconfirmed user must not loop between the
	// notice and home.
	route.Get("/email/verify", notice.Show).Name("verification.notice")
	route.Post("/email/verification-notification", notification.Store).Name("verification.send").
		Middleware(middleware.ThrottlePerHour(10).WithBucket("verification-send"))
	route.Get("/email/verify/{token}", verification.Show).Name("verification.show").
		Middleware(middleware.ThrottlePerMinute(20).WithBucket("verification-open"))
	route.Post("/email/verify", verification.Store).Name("verification.confirm").
		Middleware(middleware.ThrottlePerMinute(20).WithBucket("verification-confirm"))

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
