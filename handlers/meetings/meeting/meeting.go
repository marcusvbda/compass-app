// Package meeting serves the planning meeting between a person and the maestro.
package meeting

import (
	"context"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/aiwork"
	"app/handlers/meetings/talk"
	"app/maestros"
	"app/meetings"
	"app/models"
	"app/services"
	"app/workspaces"
)

type form struct {
	Goal string `json:"goal"`
	// CreationKey makes a repeated request find the meeting of the first one.
	CreationKey string `json:"creation_key"`
}

// Rules implements the validation of the goal.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Goal, rule.Required, rule.Max(meetings.MaxWords)),
		rule.Field(&f.CreationKey, rule.Required, rule.UUID),
	)
}

// Store starts a meeting over a goal.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	id, err := services.From(r).Meetings.Start(r, *workspaces.Current(r.Context()), input.Goal, input.CreationKey)
	if err != nil {
		return talk.Refuse(r, err)
	}

	return web.JSON(map[string]int64{"meeting": id})
}

// Show renders the meeting where it is. It is read again each time the maestro
// says something.
func Show(r *web.Request) *web.Response {
	by, id, err := talk.In(r)
	if err != nil {
		return talk.Refuse(r, err)
	}
	view, err := services.From(r).Meetings.Show(r, by, id)
	if err != nil {
		return talk.Refuse(r, err)
	}
	// Nothing is left to do in a meeting that ended.
	switch view.Status {
	case models.MeetingApproved:
		return web.RedirectRoute("projects.show", view.Project)
	case models.MeetingRejected:
		return web.RedirectRoute("projects")
	}
	maestro, err := maestros.Find(r, by.WorkspaceID)
	if err != nil {
		return web.Fail(err)
	}
	head.Merge(r, head.Head{Title: lang.Get(r, "title.meeting")})

	return inertia.Render("Meeting", inertia.Props{
		"maestro":   maestros.AppearanceOf(maestro),
		"dictation": aiwork.Hears(r),
		"meeting": inertia.Lazy(func(context.Context) (meetings.View, error) { return view, nil }).
			Live(meetings.Started{WorkspaceID: by.WorkspaceID, MeetingID: id}, meetings.Ready{WorkspaceID: by.WorkspaceID, MeetingID: id}),
	})
}
