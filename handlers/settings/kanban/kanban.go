// Package kanban serves the setting of how the workspace's new boards start.
package kanban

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
	"app/kanban"
	"app/maestros"
	"app/models"
	"app/workspaces"
)

type column struct {
	Place       string  `json:"place"`
	Name        string  `json:"name"`
	Color       *string `json:"color" transform:"lowercase"`
	Description string  `json:"description"`
}

type form struct {
	Columns []column `json:"columns"`
}

// Rules implements the validation of the set. What the columns must be to each
// other is the domain's.
func (f *form) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Columns, rule.Required, rule.Max(len(kanban.Places))))
}

// Edit shows the columns, and what each place is suggested as.
func Edit(r *web.Request) *web.Response {
	head.Merge(r, head.Head{Title: lang.Get(r, "title.settings")})
	workspaceID := workspaces.Current(r.Context()).WorkspaceID

	columns, err := kanban.Columns(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}
	maestro, err := maestros.Find(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Kanban", inertia.Props{
		"columns":   columns,
		"originals": kanban.Originals(r),
		"maestro":   maestros.ProfileOf(maestro),
	})
}

// Update saves the whole set.
func Update(r *web.Request) *web.Response {
	input, err := r.Validate[form]()
	if err != nil {
		return web.Fail(err)
	}

	columns := make([]kanban.Column, len(input.Columns))
	for i, sent := range input.Columns {
		columns[i] = kanban.Column{Place: sent.Place, Name: sent.Name, Color: sent.Color, Description: sent.Description}
	}

	err = kanban.Replace(r, workspaces.Current(r.Context()).WorkspaceID, models.CurrentUser(r).ID, columns,
		audit.OriginOf(r))
	if err != nil {
		return failure(r, err)
	}

	return web.NoContent()
}

// failure puts what the domain refused on the column's field.
func failure(r *web.Request, err error) *web.Response {
	if errors.Is(err, kanban.ErrMissingPlace) {
		return web.Invalid("columns", lang.Get(r, "kanban.missing_place"))
	}

	var refused *kanban.RefusedError
	if !errors.As(err, &refused) {
		return web.Fail(err)
	}

	field, key := "name", "kanban.name"
	switch {
	case errors.Is(err, kanban.ErrPlace):
		field, key = "place", "kanban.place"
	case errors.Is(err, kanban.ErrNameTaken):
		key = "kanban.name_taken"
	case errors.Is(err, kanban.ErrColor):
		field, key = "color", "kanban.color"
	case errors.Is(err, kanban.ErrDescription):
		field, key = "description", "kanban.description"
	}

	return web.Invalid("columns."+strconv.Itoa(refused.Index)+"."+field, lang.Get(r, key))
}
