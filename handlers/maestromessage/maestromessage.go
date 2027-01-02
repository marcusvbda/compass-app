// Package maestromessage takes what a person writes to the maestro on the home.
package maestromessage

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/meetings/talk"
	"app/meetings"
	"app/services"
	"app/workspaces"
)

type form struct {
	Message     string `json:"message"`
	CreationKey string `json:"creation_key"`
}

// Rules implements the validation of the message.
func (f *form) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Message, rule.Required, rule.Max(meetings.MaxWords)),
		rule.Field(&f.CreationKey, rule.Required, rule.UUID),
	)
}

// Store opens a meeting when the message is a goal. For anything else the
// meeting is null, and the page keeps the message.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	id, err := services.From(r).Meetings.Hear(r, *workspaces.Current(r.Context()), input.Message, input.CreationKey)
	if err != nil {
		return talk.Refuse(r, err)
	}
	if id == 0 {
		return web.JSON(map[string]any{"meeting": nil})
	}

	return web.JSON(map[string]int64{"meeting": id})
}
