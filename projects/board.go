package projects

import (
	"context"
	"fmt"
	"slices"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/kanban"
	"app/models"
	"app/workspaces"
)

// Board is a project as its page shows it, with only what the person may see.
type Board struct {
	ID       int64        `json:"id"`
	Name     string       `json:"name"`
	EndsOn   date.Date    `json:"endsOn"`
	EndLabel string       `json:"endLabel"`
	Today    date.Date    `json:"today"`
	Columns  []ColumnView `json:"columns"`
	Tasks    []TaskView   `json:"tasks"`
	// People is who does the tasks that are shown.
	People []PersonView `json:"people"`
	// Next is the task to do first, or zero.
	Next int64 `json:"next"`
}

// ColumnView is a column of the board.
type ColumnView struct {
	ID          int64   `json:"id"`
	Place       string  `json:"place"`
	Name        string  `json:"name"`
	Color       *string `json:"color"`
	Description string  `json:"description"`
}

// TaskView is a card of the board.
type TaskView struct {
	ID       int64  `json:"id"`
	ColumnID int64  `json:"columnId"`
	Title    string `json:"title"`
	Details  string `json:"details"`
	// PersonID is who does it, or nil for nobody.
	PersonID *int64    `json:"personId"`
	StartsOn date.Date `json:"startsOn"`
	EndsOn   date.Date `json:"endsOn"`
	Critical bool      `json:"critical"`
}

// PersonView is someone with work in the project.
type PersonView struct {
	ID          int64   `json:"id"`
	Name        string  `json:"name"`
	You         bool    `json:"you"`
	AvatarColor *string `json:"avatarColor"`
	AvatarURL   *string `json:"avatarUrl"`
}

// Show returns the board of a project the person may see. Whether someone who does
// not run the workspace sees the tasks of the others is the workspace's choice.
func Show(ctx context.Context, by workspaces.Membership, projectID int64) (Board, error) {
	query, member, err := visible(ctx, by)
	if err != nil {
		return Board{}, err
	}
	project, err := query.Where("id", "=", projectID).First(ctx)
	if db.IsNotFound(err) {
		return Board{}, ErrNotFound
	}
	if err != nil {
		return Board{}, fmt.Errorf("find project: %w", err)
	}
	board := Board{ID: project.ID, Name: project.Name, EndsOn: project.EndsOn, EndLabel: project.EndLabel}
	if board.Today, err = workspaces.Today(ctx, by.WorkspaceID); err != nil {
		return board, err
	}
	if board.Columns, err = columnsOf(ctx, project); err != nil {
		return board, err
	}

	tasks := model.Query[models.Task]().Where("workspace_id", "=", by.WorkspaceID).Where("project_id", "=", project.ID)
	if !by.Role.Manages() {
		workspace, err := workspaces.Get(ctx, by.WorkspaceID)
		if err != nil {
			return board, err
		}
		if workspace.TaskVisibility != models.VisibilityAll {
			tasks = tasks.Where("member_id", "=", member)
		}
	}
	found, err := tasks.OrderBy("position").OrderBy("id").Get(ctx)
	if err != nil {
		return board, fmt.Errorf("list tasks: %w", err)
	}
	board.Tasks = make([]TaskView, len(found))
	for i, task := range found {
		board.Tasks[i] = TaskView{
			ID: task.ID, ColumnID: task.ColumnID, Title: task.Title, Details: task.Details, PersonID: task.MemberID,
			StartsOn: task.StartsOn, EndsOn: task.EndsOn, Critical: task.Critical,
		}
	}
	board.Next = next(board)
	board.People, err = peopleOf(ctx, by.WorkspaceID, member, board.Tasks)

	return board, err
}

func columnsOf(ctx context.Context, project models.Project) ([]ColumnView, error) {
	rows, err := model.Query[models.ProjectColumn]().
		Where("workspace_id", "=", project.WorkspaceID).Where("project_id", "=", project.ID).Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list project columns: %w", err)
	}
	columns := make([]ColumnView, len(rows))
	for i, row := range rows {
		columns[i] = ColumnView{ID: row.ID, Place: row.Place, Name: row.Name, Color: row.Color}
		if row.Description != nil {
			columns[i].Description = *row.Description
		}
	}
	slices.SortFunc(columns, func(a, b ColumnView) int {
		return slices.Index(kanban.Places, a.Place) - slices.Index(kanban.Places, b.Place)
	})

	return columns, nil
}

// next returns the first task that nobody started, in the order of the board.
func next(board Board) int64 {
	for _, task := range board.Tasks {
		column := slices.IndexFunc(board.Columns, func(column ColumnView) bool { return column.ID == task.ColumnID })
		if column >= 0 && board.Columns[column].Place == kanban.PlaceTodo {
			return task.ID
		}
	}

	return 0
}

func peopleOf(ctx context.Context, workspaceID, you int64, tasks []TaskView) ([]PersonView, error) {
	members, err := workspaces.Members(ctx, workspaceID)
	if err != nil {
		return nil, err
	}
	people := []PersonView{}
	for _, person := range members {
		if slices.ContainsFunc(tasks, func(task TaskView) bool { return task.PersonID != nil && *task.PersonID == person.ID }) {
			people = append(people, PersonView{
				ID: person.ID, Name: person.Name, You: person.ID == you, AvatarColor: person.AvatarColor, AvatarURL: person.AvatarURL,
			})
		}
	}

	return people, nil
}
