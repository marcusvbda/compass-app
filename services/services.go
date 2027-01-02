// Package services builds the application's service graph.
package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/accounts"
	"app/aiusage"
	"app/aiwork"
	"app/demo"
	"app/dictation"
	"app/invitations"
	"app/meetings"
	"app/onboarding"
	"app/systemmail"
)

type Services struct {
	Accounts    *accounts.Service
	AI          *aiwork.Runner
	AIUsage     *aiusage.Ledger
	Demo        demo.Settings
	Dictation   *dictation.Service
	Invitations *invitations.Service
	Mail        *systemmail.Sender
	Meetings    *meetings.Service
	Onboarding  *onboarding.Service
}

func New(env *config.Env, app *laravel.App) Services {
	mailer := systemmail.NewSender(app.Config().App.URL, env.String("MAIL_REPLY_TO", ""))
	inviter := invitations.NewService(mailer)
	usage := aiusage.FromEnv(env)
	runner := aiwork.NewRunner(aiwork.Read(env), usage)

	return Services{
		Accounts:    accounts.NewService(mailer, accounts.Settings{SignUpOpen: env.Bool("REGISTRATION_ENABLED")}),
		AI:          runner,
		AIUsage:     usage,
		Demo:        demo.FromEnv(env),
		Dictation:   dictation.NewService(runner),
		Invitations: inviter,
		Mail:        mailer,
		Meetings:    meetings.NewService(runner, meetings.QuestionLimit(env)),
		Onboarding:  onboarding.NewService(inviter),
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}

// MeetingService gives the jobs of the meetings their service, without the
// meetings knowing this package.
func (s *Services) MeetingService() *meetings.Service { return s.Meetings }
