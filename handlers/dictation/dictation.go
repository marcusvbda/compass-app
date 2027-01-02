// Package dictation turns a recording into text, for the person to read.
package dictation

import (
	"errors"

	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/dictation"
	"app/handlers/forms"
	"app/services"
	"app/workspaces"
)

type form struct {
	Recording *web.Upload `json:"recording"`
}

// Rules implements the validation of the file. What it is, is found in it by the
// domain: neither its name nor the type it claims is read.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Recording, rule.Required))
}

// Store returns what was said. Nothing is kept.
func Store(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}
	recording, err := input.Recording.Open()
	if err != nil {
		return web.Fail(err)
	}
	defer func() { _ = recording.Close() }()

	text, err := services.From(r).Dictation.Write(r, *workspaces.Current(r.Context()), recording)
	switch {
	case errors.Is(err, dictation.ErrSilent):
		return web.JSON(map[string]string{"text": ""})
	case errors.Is(err, dictation.ErrRecording):
		return web.Invalid("recording", lang.Get(r, "dictation.recording"))
	case err != nil:
		return forms.Refused(err)
	}

	return web.JSON(map[string]string{"text": text})
}
