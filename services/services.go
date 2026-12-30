// Package services builds the application's service graph.
package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/accounts"
	"app/demo"
	"app/systemmail"
)

type Services struct {
	Accounts *accounts.Service
	Demo     demo.Settings
	Mail     *systemmail.Sender
}

func New(env *config.Env, app *laravel.App) Services {
	mailer := systemmail.NewSender(app.Config().App.URL, env.String("MAIL_REPLY_TO", ""))

	return Services{
		Accounts: accounts.NewService(mailer, accounts.Settings{SignUpOpen: env.Bool("REGISTRATION_ENABLED")}),
		Demo:     demo.FromEnv(env),
		Mail:     mailer,
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
