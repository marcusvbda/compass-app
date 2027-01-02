// Package talk holds what the handlers of a meeting have in common: who asks, in
// which meeting, the answer as it arrives, and what a refusal looks like.
package talk

import (
	"errors"
	"net/http"

	"go.laravel.com/date"
	"go.laravel.com/lang"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/forms"
	"app/meetings"
	"app/models"
	"app/workspaces"
)

// In returns who asks, and the meeting named in the address. The meeting is only
// a request: the service finds it among the person's own.
func In(r *web.Request) (workspaces.Membership, int64, error) {
	id, err := Number(r, "meeting")

	return *workspaces.Current(r.Context()), id, err
}

// Number reads an identifier of the address.
func Number(r *web.Request, name string) (int64, error) {
	id, err := r.PathInt(name)
	if err != nil {
		return 0, meetings.ErrNotFound
	}

	return int64(id), nil
}

// Answer is an answer as the page sends it. What the turn takes of it is the
// domain's.
type Answer struct {
	Number *int    `json:"number"`
	Option *int    `json:"option"`
	From   *int    `json:"from"`
	To     *int    `json:"to"`
	Date   string  `json:"date"`
	Person *int64  `json:"person"`
	Yes    *bool   `json:"yes"`
	Way    *string `json:"way"`
	Text   string  `json:"text"`
	Spoken bool    `json:"spoken"`
}

// Fields returns the rules of the answer's fields.
func (f *Answer) Fields() []validation.FieldRules {
	return []validation.FieldRules{
		rule.Field(&f.Date, rule.Max(len("2006-01-02"))),
		rule.Field(&f.Way, rule.In(models.WayCut, models.WayMove)),
		rule.Field(&f.Text, rule.Max(meetings.MaxWords)),
	}
}

// Given converts the validated input.
func (f *Answer) Given() (meetings.Answer, error) {
	given := meetings.Answer{Text: f.Text, Spoken: f.Spoken, Value: models.AnswerValue{
		Number: f.Number, Option: f.Option, From: f.From, To: f.To, Person: f.Person, Yes: f.Yes,
	}}
	if f.Way != nil {
		given.Value.Way = *f.Way
	}
	if f.Date != "" {
		day, err := date.Parse(f.Date)
		if err != nil {
			return given, meetings.ErrAnswer
		}
		given.Value.Date = &day
	}

	return given, nil
}

// Refuse turns what the domain refused into a response.
func Refuse(r *web.Request, err error) *web.Response {
	switch {
	case errors.Is(err, meetings.ErrNotFound):
		return web.Abort(http.StatusNotFound)
	case errors.Is(err, meetings.ErrStale):
		return web.JSON(map[string]string{"code": "meeting_moved_on"}).WithStatus(http.StatusConflict)
	case errors.Is(err, meetings.ErrPlanChanged):
		return web.JSON(map[string]string{"code": "plan_changed"}).WithStatus(http.StatusConflict)
	case errors.Is(err, meetings.ErrForbidden):
		return web.Abort(http.StatusForbidden)
	case errors.Is(err, meetings.ErrRoutine):
		return web.Invalid("answer", lang.Get(r, "meeting.routine"))
	case errors.Is(err, meetings.ErrAnswer):
		return web.Invalid("answer", lang.Get(r, "meeting.invalid_answer"))
	default:
		return forms.Refused(err)
	}
}
