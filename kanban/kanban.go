// Package kanban keeps how the workspace's new boards start. A column's place
// decides what it means; a person chooses its name and color.
package kanban

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"go.laravel.com/db"
	"go.laravel.com/lang"
	"go.laravel.com/model"

	"app/audit"
	"app/models"
)

// The places a column may stand in, in the order of the board.
const (
	PlaceTodo   = "todo"
	PlaceReady  = "ready"
	PlaceDoing  = "doing"
	PlaceReview = "review"
	PlaceDone   = "done"
)

// Places is every place, in the order of the board.
var Places = []string{PlaceTodo, PlaceReady, PlaceDoing, PlaceReview, PlaceDone}

// Limits of what a person writes. The client's are in features/kanban/schemas.ts.
const (
	MaxName        = 24
	MaxDescription = 240
)

var color = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// Optional reports whether a board may do without the stage of that place.
func Optional(place string) bool { return place == PlaceReady || place == PlaceReview }

// Column is one column of a board.
type Column struct {
	Place string  `json:"place"`
	Name  string  `json:"name"`
	Color *string `json:"color"`
	// Description is empty for the fixed places.
	Description string `json:"description"`
}

// What the domain refuses, each about one column.
var (
	ErrPlace       = errors.New("not a place of the board, or one used twice")
	ErrName        = errors.New("a column needs a name within the limit")
	ErrNameTaken   = errors.New("two columns have the same name")
	ErrColor       = errors.New("not a color")
	ErrDescription = errors.New("only optional stages explain themselves, within the limit")
	// ErrMissingPlace reports a board without one of the three fixed columns.
	ErrMissingPlace = errors.New("a board needs its three fixed columns")
)

// RefusedError says which column of a set was refused, and why.
type RefusedError struct {
	Index  int
	Reason error
}

func (e *RefusedError) Error() string { return fmt.Sprintf("column %d: %v", e.Index, e.Reason) }

// Unwrap gives the reason.
func (e *RefusedError) Unwrap() error { return e.Reason }

// Original returns a place's column as the product suggests it, the optional
// ones included.
func Original(ctx context.Context, place string) Column {
	// The one in progress follows the workspace's color.
	colors := map[string]string{PlaceTodo: "#7d8894", PlaceReady: "#2380f5", PlaceReview: "#8a3df0", PlaceDone: "#17b765"}
	column := Column{Place: place, Name: lang.Get(ctx, "kanban.columns."+place)}
	if chosen, ok := colors[place]; ok {
		column.Color = &chosen
	}

	return column
}

// Originals returns the suggestion for every place.
func Originals(ctx context.Context) []Column {
	columns := make([]Column, len(Places))
	for i, place := range Places {
		columns[i] = Original(ctx, place)
	}

	return columns
}

// defaults is what a workspace starts with: the three fixed columns.
func defaults(ctx context.Context) []Column {
	return []Column{Original(ctx, PlaceTodo), Original(ctx, PlaceDoing), Original(ctx, PlaceDone)}
}

// Seed gives a new workspace its three columns. Call it in the transaction that
// creates the workspace.
func Seed(ctx context.Context, workspaceID int64) error {
	return insert(ctx, workspaceID, defaults(ctx))
}

// Columns returns the workspace's columns in the order of the board.
func Columns(ctx context.Context, workspaceID int64) ([]Column, error) {
	rows, err := model.Query[models.KanbanDefaultColumn]().Where("workspace_id", "=", workspaceID).Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list kanban columns: %w", err)
	}
	if len(rows) == 0 {
		return defaults(ctx), nil
	}

	columns := make([]Column, len(rows))
	for i, row := range rows {
		columns[i] = Column{Place: row.Place, Name: row.Name, Color: row.Color}
		if row.Description != nil {
			columns[i].Description = *row.Description
		}
	}
	sortByPlace(columns)

	return columns, nil
}

// Replace saves the whole set of columns over the one there is.
func Replace(ctx context.Context, workspaceID, actorID int64, columns []Column, origin audit.Origin) error {
	columns, err := checked(columns)
	if err != nil {
		return err
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		// Two saves at once would otherwise both delete, and then both insert.
		_, err := model.Query[models.Workspace]().Where("id", "=", workspaceID).LockForUpdate().First(ctx)
		if err != nil {
			return fmt.Errorf("lock workspace: %w", err)
		}
		_, err = model.Query[models.KanbanDefaultColumn]().Where("workspace_id", "=", workspaceID).Delete(ctx)
		if err != nil {
			return fmt.Errorf("remove kanban columns: %w", err)
		}
		if err := insert(ctx, workspaceID, columns); err != nil {
			return err
		}

		return audit.Record(ctx, audit.Event{
			Action: audit.KanbanUpdated, Result: models.AuditSuccess,
			ActorUserID: actorID, WorkspaceID: workspaceID, Origin: origin,
		})
	})
}

func insert(ctx context.Context, workspaceID int64, columns []Column) error {
	for _, column := range columns {
		row := models.KanbanDefaultColumn{
			WorkspaceID: workspaceID, Place: column.Place, Name: column.Name, Color: column.Color,
		}
		if column.Description != "" {
			row.Description = &column.Description
		}
		if err := model.Create(ctx, &row); err != nil {
			return fmt.Errorf("add kanban column %s: %w", column.Place, err)
		}
	}

	return nil
}

// checked returns the set trimmed, or what is wrong with it.
func checked(columns []Column) ([]Column, error) {
	clean := slices.Clone(columns)
	places, names := map[string]bool{}, map[string]bool{}

	for i := range clean {
		column := &clean[i]
		column.Name = strings.TrimSpace(column.Name)
		column.Description = strings.TrimSpace(column.Description)
		name := strings.ToLower(column.Name)

		var reason error
		switch {
		case !slices.Contains(Places, column.Place) || places[column.Place]:
			reason = ErrPlace
		case column.Name == "" || utf8.RuneCountInString(column.Name) > MaxName:
			reason = ErrName
		case names[name]:
			reason = ErrNameTaken
		case column.Color != nil && !color.MatchString(*column.Color):
			reason = ErrColor
		case column.Description != "" &&
			(!Optional(column.Place) || utf8.RuneCountInString(column.Description) > MaxDescription):
			reason = ErrDescription
		}
		if reason != nil {
			return nil, &RefusedError{Index: i, Reason: reason}
		}
		places[column.Place], names[name] = true, true
	}

	for _, place := range Places {
		if !Optional(place) && !places[place] {
			return nil, ErrMissingPlace
		}
	}

	return clean, nil
}

func sortByPlace(columns []Column) {
	slices.SortFunc(columns, func(a, b Column) int {
		return slices.Index(Places, a.Place) - slices.Index(Places, b.Place)
	})
}
