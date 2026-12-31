// Package onboarding serves the first-workspace wizard.
package onboarding

import (
	"errors"
	"strconv"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/forms"
	"app/invitations"
	"app/maestros"
	"app/models"
	"app/onboarding"
	"app/services"
	"app/workspaces"
)

type form struct {
	forms.Workspace
	forms.Maestro
	Autonomy    string          `json:"autonomy"`
	Visibility  string          `json:"visibility"`
	Invitations []forms.Invitee `json:"invitations"`
}

// Rules implements the validation of every answer of the wizard.
func (f *form) Rules() validation.Rules {
	fields := append(f.Workspace.Fields(), f.Maestro.Fields()...)
	fields = append(fields,
		rule.Field(&f.Autonomy, forms.AutonomyRules()...),
		rule.Field(&f.Visibility, rule.Required, rule.In("own", "all")),
		rule.Field(&f.Invitations, rule.Max(invitations.MaxPeople)),
	)

	return validation.For(f, fields...)
}

// Show renders the wizard. It keeps its answers in the browser until the last
// step sends them.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.onboarding")})

	// Only to say, on the team step, that one's own address is no invitation.
	return inertia.Render("Onboarding", inertia.Props{"ownerEmail": models.CurrentUser(r).Email})
}

// Store saves every answer at once. A repeated request succeeds and saves
// nothing new.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	settings, refused := input.Maestro.Settings(r)
	if refused != nil {
		return refused
	}

	details := input.Workspace.Details()
	details.TaskVisibility = models.TaskVisibility(input.Visibility)
	answers := onboarding.Answers{Workspace: details, Maestro: settings, Autonomy: input.Autonomy}
	for _, invitee := range input.Invitations {
		answers.People = append(answers.People, invitee.Person())
	}

	workspaceID, err := services.From(r).Onboarding.Complete(r, models.CurrentUser(r).ID, answers, audit.OriginOf(r))
	if err != nil {
		return failure(r, err)
	}
	r.Session().Put(workspaces.SessionKey, workspaceID)

	return web.NoContent()
}

// failure puts what the domain refused on the field it belongs to.
func failure(r *web.Request, err error) *web.Response {
	var refused *invitations.RefusedError

	switch {
	case errors.As(err, &refused):
		key := "team.repeated"
		if errors.Is(err, invitations.ErrOwnEmail) {
			key = "team.own_email"
		}

		return web.Invalid("invitations."+strconv.Itoa(refused.Index)+".email", lang.Get(r, key))
	case errors.Is(err, invitations.ErrFull):
		return web.Invalid("invitations", lang.Get(r, "team.full", "max", strconv.Itoa(invitations.MaxPeople)))
	case errors.Is(err, maestros.ErrNoDrawing):
		return web.Invalid("drawing", lang.Get(r, "onboarding.drawing"))
	case errors.Is(err, workspaces.ErrAlreadyMember):
		return web.Invalid("workspace_name", lang.Get(r, "onboarding.already_member"))
	default:
		return web.Fail(err)
	}
}
