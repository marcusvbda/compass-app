// Package bootstrap wires the application together.
package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/lang"
	"app/listeners"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
)

// Options configures the application for the server, the CLI, and tests.
func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			Bare:     routes.Bare,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Web.Append(auth.Session[models.User]{})

			m.Web.Append(inertia.Middleware{
				Share:     share,
				ErrorPage: "Error",
			})
		},
		Configure:    configure,
		Register:     registerMail,
		Views:        resources.Views,
		Translations: lang.Files,

		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
	}
}

// configure adjusts what the environment variables cannot express.
func configure(cfg *config.Config, _ *config.Env) {
	// Session settings on each new connection. They are lost behind a
	// transaction pooler, which would need them on the database role instead.
	cfg.Database.Init = []string{
		"set statement_timeout = '15s'",
		"set lock_timeout = '5s'",
		"set idle_in_transaction_session_timeout = '30s'",
	}
}

// share holds the props every page receives. Send nothing sensitive here.
func share(r *web.Request) (inertia.Props, error) {
	return inertia.Props{
		"appName": config.From(r).App.Name,
	}, nil
}
