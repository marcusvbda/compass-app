// Package onboarding serves the wizard that creates a workspace.
package onboarding

import (
	"errors"
	"strconv"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/str"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/audit"
	"app/handlers/forms"
	"app/invitations"
	"app/maestros"
	"app/models"
	"app/onboarding"
	"app/photos"
	"app/services"
	"app/workspaces"
)

type form struct {
	forms.Workspace
	forms.Maestro
	// Logo may be left out: the initials stand in for it.
	Logo        *string `json:"logo"`
	CreationKey string  `json:"creation_key"`
	Autonomy    string  `json:"autonomy"`
	Visibility  string  `json:"visibility"`
	// What the owner does in the operation. Their position is not asked: it
	// follows from the role.
	Responsibilities        string          `json:"responsibilities"`
	ParticipatesInOperation *bool           `json:"participates_in_operation"`
	Invitations             []forms.Invitee `json:"invitations"`
}

// Rules implements the validation of every answer of the wizard.
func (f *form) Rules() validation.Rules {
	fields := append(f.Workspace.Fields(), f.Maestro.Fields()...)
	fields = append(fields,
		rule.Field(&f.CreationKey, rule.Required, rule.UUID),
		rule.Field(&f.Autonomy, forms.AutonomyRules()...),
		rule.Field(&f.Visibility, rule.Required, rule.In("own", "all")),
		forms.ResponsibilitiesField(&f.Responsibilities),
		rule.Field(&f.ParticipatesInOperation, rule.Required),
		rule.Field(&f.Invitations, rule.Max(invitations.MaxPeople)),
	)

	return validation.For(f, fields...)
}

// Show renders the wizard. It keeps its answers in the browser until the last
// step sends them.
func Show(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.onboarding")})

	return inertia.Render("Onboarding", inertia.Props{
		// Only to say, on the team step, that one's own address is no invitation.
		"ownerEmail": models.CurrentUser(r).Email,
		// Sent back with the answers, so that repeating them creates nothing new.
		"creationKey": str.UUID(),
	})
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
	answers := onboarding.Answers{
		Key: input.CreationKey, Workspace: details, Maestro: settings, Autonomy: input.Autonomy,
		Duties: workspaces.Duties{
			Responsibilities: input.Responsibilities, ParticipatesInOperation: *input.ParticipatesInOperation,
		},
	}
	for _, invitee := range input.Invitations {
		answers.People = append(answers.People, invitee.Person())
	}
	if input.Logo != nil {
		answers.Logo, err = photos.Decode(*input.Logo)
		if errors.Is(err, photos.ErrPhoto) {
			return web.Invalid("logo", lang.Get(r, "workspace.logo"))
		}
		if err != nil {
			return web.Fail(err)
		}
	}

	workspaceID, err := services.From(r).Onboarding.Complete(r, models.CurrentUser(r).ID, answers, audit.OriginOf(r))
	if err != nil {
		return failure(r, err)
	}
	workspaces.Enter(r, workspaceID)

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
	case errors.Is(err, workspaces.ErrOwnedLimit):
		return web.Invalid("workspace_name",
			lang.Choice(r, workspaces.MaxOwned, "onboarding.owned_limit", "onboarding.owned_limit"))
	default:
		return web.Fail(err)
	}
}
