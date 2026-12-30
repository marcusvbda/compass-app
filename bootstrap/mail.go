package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/mail/resend"

	"app/systemmail"
)

// registerMail stops the application when email is set up unsafely, and guards
// the provider's transport.
func registerMail(app *laravel.Registrar) error {
	cfg, env := app.Config(), app.Env()

	delivery := systemmail.Delivery{
		Environment:       cfg.App.Env,
		Mailer:            cfg.Mail.Mailer,
		Failover:          cfg.Mail.Failover,
		AllowRealDelivery: env.Bool("MAIL_ALLOW_REAL_DELIVERY", false),
		Allowlist:         env.List("MAIL_RECIPIENT_ALLOWLIST"),
	}
	if err := delivery.Check(); err != nil {
		return err
	}

	app.Mailer("resend", systemmail.GuardTransport(&resend.Transport{Key: cfg.Mail.Resend.Key}, delivery.Allowlist))

	return nil
}
