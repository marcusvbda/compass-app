// Package bootstrap wires the application together.
package bootstrap

import (
	"errors"
	"log/slog"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/assets"
	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/handlers/auth/registration"
	"app/jobs"
	"app/lang"
	"app/listeners"
	"app/models"
	"app/observability"
	"app/resources"
	"app/routes"
	"app/security"
	"app/services"
	"app/workspaces"
)

// How long "keep me signed in" lasts.
const rememberFor = 30 * 24 * time.Hour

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
			m.Global.Append(security.Headers{}, assets.Cache{})

			// Ahead of the CSRF check, which would answer first.
			m.Web.Prepend(registration.Gate{})
			// First in the web group, so it times everything below it.
			m.Web.Prepend(observability.RequestLog{})
			m.Web.Append(auth.Session[models.User]{RememberFor: rememberFor})
			// Before Inertia, whose shared props read the workspace.
			m.Web.Append(workspaces.Resolve{})
			m.Web.Append(inertia.Middleware{
				Share:          share,
				ErrorPage:      "Error",
				EncryptHistory: true,
			})
		},
		Password: rule.Password.Min(10),
		LogHandler: func(next slog.Handler, env *config.Env) (slog.Handler, error) {
			// Locally the log mailer is how a developer gets a link.
			if env.String("APP_ENV", "production") == "local" {
				return observability.Redact(next, "mail logged"), nil
			}

			return observability.Redact(next), nil
		},
		Configure:    configure,
		Register:     register,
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

// register adds what needs the environment, and stops the application when a part
// of it is set up unsafely.
func register(app *laravel.Registrar) error {
	return errors.Join(registerMail(app), registerAI(app))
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

// share holds the props every page receives. Send nothing sensitive here: of an
// account, only the signed-in person's own.
func share(r *web.Request) (inertia.Props, error) {
	memberships := workspaces.All(r.Context())
	choices := make([]map[string]any, len(memberships))
	for i, membership := range memberships {
		choices[i] = map[string]any{
			"id": membership.WorkspaceID, "name": membership.Name, "role": membership.Role,
			"accentColor": membership.AccentColor, "logoColor": membership.LogoColor, "logoUrl": membership.LogoURL,
		}
	}
	props := inertia.Props{
		"appName":            config.From(r).App.Name,
		"auth":               map[string]any{"user": nil},
		"workspace":          nil,
		"workspaces":         choices,
		"canCreateWorkspace": workspaces.CanOwnAnother(memberships),
	}
	if user := models.CurrentUser(r); user != nil {
		props["auth"] = map[string]any{"user": map[string]any{
			"id": user.ID, "name": user.Name, "email": user.Email, "avatarColor": user.AvatarColor, "avatarUrl": user.AvatarURL(),
		}}
	}
	if current := workspaces.Current(r.Context()); current != nil {
		props["workspace"] = map[string]any{
			"id": current.WorkspaceID, "name": current.Name, "role": current.Role, "accentColor": current.AccentColor,
			"logoColor": current.LogoColor, "logoUrl": current.LogoURL, "position": current.Position,
		}
	}

	return props, nil
}
