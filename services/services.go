// Package services builds the application's service graph.
package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/demo"
	"app/systemmail"
)

type Services struct {
	Demo demo.Settings
	Mail *systemmail.Sender
}

func New(env *config.Env, app *laravel.App) Services {
	return Services{
		Demo: demo.FromEnv(env),
		Mail: systemmail.NewSender(app.Config().App.URL, env.String("MAIL_REPLY_TO", "")),
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
