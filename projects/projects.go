// Package projects keeps the work a workspace agreed to do: each project, its
// board, and its tasks. A project starts from a plan that a person approved.
package projects

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/pagination"

	"app/kanban"
	"app/models"
	"app/workspaces"
)

// ErrNotFound reports a project that the workspace does not have, or that the
// person takes no part in.
var ErrNotFound = errors.New("project not found")

// Draft is a project to create, already checked.
type Draft struct {
	// MeetingID is where it was agreed. There is one project for each.
	MeetingID        int64
	Name, Goal       string
	EndLabel         string
	StartsOn, EndsOn date.Date
	Tasks            []DraftTask
}

// DraftTask is a task of a project to create.
type DraftTask struct {
	// Key names it among the tasks of the draft.
	Key            string
	Title, Details string
	// MemberID is who does it, or zero.
	MemberID         int64
	StartsOn, EndsOn date.Date
	Critical         bool
	// After is the keys of the ones it waits for.
	After []string
}

// Create makes the project, its board with the workspace's columns as they are
// now, and its tasks, all of them still to do. Call it in the transaction that
// approves the plan.
func Create(ctx context.Context, workspaceID int64, draft Draft) (int64, error) {
	project := models.Project{
		WorkspaceID: workspaceID, MeetingID: draft.MeetingID, Name: draft.Name, Goal: draft.Goal,
		StartsOn: draft.StartsOn, EndsOn: draft.EndsOn, EndLabel: draft.EndLabel,
	}
	if err := model.Create(ctx, &project); err != nil {
		return 0, fmt.Errorf("create project: %w", err)
	}
	todo, err := addBoard(ctx, project)
	if err != nil {
		return 0, err
	}

	tasks := slices.Clone(draft.Tasks)
	slices.SortStableFunc(tasks, inOrder)
	ids := make(map[string]int64, len(tasks))
	for position, planned := range tasks {
		task := models.Task{
			WorkspaceID: workspaceID, ProjectID: project.ID, ColumnID: todo, Title: planned.Title, Details: planned.Details,
			StartsOn: planned.StartsOn, EndsOn: planned.EndsOn, Position: position, Critical: planned.Critical,
		}
		if planned.MemberID != 0 {
			task.MemberID = &planned.MemberID
		}
		if err := model.Create(ctx, &task); err != nil {
			return 0, fmt.Errorf("create task: %w", err)
		}
		ids[planned.Key] = task.ID
	}
	var waits []models.TaskDependency
	for _, task := range tasks {
		for _, key := range task.After {
			waits = append(waits, models.TaskDependency{
				WorkspaceID: workspaceID, ProjectID: project.ID, TaskID: ids[task.Key], DependsOnID: ids[key],
			})
		}
	}
	if err := model.CreateMany(ctx, waits); err != nil {
		return 0, fmt.Errorf("create task dependencies: %w", err)
	}

	return project.ID, nil
}

// inOrder is the order of the board: what starts first, and then what cannot wait.
func inOrder(a, b DraftTask) int {
	switch {
	case a.StartsOn != b.StartsOn:
		return b.StartsOn.DaysUntil(a.StartsOn)
	case a.Critical != b.Critical && a.Critical:
		return -1
	case a.Critical != b.Critical:
		return 1
	default:
		return 0
	}
}

// addBoard copies the workspace's columns, and returns the one of what is to do.
func addBoard(ctx context.Context, project models.Project) (int64, error) {
	columns, err := kanban.Columns(ctx, project.WorkspaceID)
	if err != nil {
		return 0, err
	}
	var todo int64
	for _, column := range columns {
		row := models.ProjectColumn{
			WorkspaceID: project.WorkspaceID, ProjectID: project.ID, Place: column.Place, Name: column.Name, Color: column.Color,
		}
		if column.Description != "" {
			row.Description = &column.Description
		}
		if err := model.Create(ctx, &row); err != nil {
			return 0, fmt.Errorf("create project column: %w", err)
		}
		if column.Place == kanban.PlaceTodo {
			todo = row.ID
		}
	}

	return todo, nil
}

// MadeFrom returns the project that a meeting became, or zero.
func MadeFrom(ctx context.Context, workspaceID, meetingID int64) (int64, error) {
	project, err := model.Query[models.Project]().Where("workspace_id", "=", workspaceID).Where("meeting_id", "=", meetingID).First(ctx)
	if db.IsNotFound(err) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("find the meeting's project: %w", err)
	}

	return project.ID, nil
}

// visible is the projects the person may see: every one for who runs the
// workspace, and for anyone else those in which they have a task.
func visible(ctx context.Context, by workspaces.Membership) (query *model.Builder[models.Project], member int64, err error) {
	if member, err = workspaces.MemberOf(ctx, by); err != nil {
		return nil, 0, err
	}
	query = model.Query[models.Project]().Where("workspace_id", "=", by.WorkspaceID)
	if !by.Role.Manages() {
		query = query.WhereExists(db.Table("tasks").SelectRaw("1").Where("tasks.workspace_id", "=", by.WorkspaceID).
			Where("tasks.member_id", "=", member).WhereColumn("tasks.project_id", "=", "projects.id"))
	}

	return query, member, nil
}

// Summary is a project in the list.
type Summary struct {
	ID       int64     `json:"id"`
	Name     string    `json:"name"`
	EndsOn   date.Date `json:"endsOn"`
	EndLabel string    `json:"endLabel"`
}

// PageSize is how many projects are listed at a time.
const PageSize = 20

// List returns a page of the projects the person may see, the newest first.
func List(ctx context.Context, by workspaces.Membership, page pagination.Page) (*pagination.CursorPaginator[Summary], error) {
	query, _, err := visible(ctx, by)
	if err != nil {
		return nil, err
	}
	found, err := query.OrderByDesc("id").CursorPaginate(ctx, page)
	if err != nil {
		return nil, fmt.Errorf("list projects: %w", err)
	}

	return found.Map(func(project models.Project) Summary {
		return Summary{ID: project.ID, Name: project.Name, EndsOn: project.EndsOn, EndLabel: project.EndLabel}
	}), nil
}

// Load is what a person has to do in every project of the workspace.
type Load struct {
	// Open is how many tasks are not done.
	Open int
	// Next is the day the first of them ends, when there is one.
	Next *date.Date
}

// Workload returns the load of each member who has any, by member.
func Workload(ctx context.Context, workspaceID int64) (map[int64]Load, error) {
	type row struct {
		MemberID int64
		Open     int
		Next     date.Date
	}
	rows, err := db.Table("tasks").
		Join("project_columns", "project_columns.id", "=", "tasks.column_id").
		Select("tasks.member_id").SelectRaw("count(*) as open").SelectRaw("min(tasks.ends_on) as next").
		Where("tasks.workspace_id", "=", workspaceID).WhereNotNull("tasks.member_id").
		Where("project_columns.place", "<>", kanban.PlaceDone).
		GroupBy("tasks.member_id").Get[row](ctx)
	if err != nil {
		return nil, fmt.Errorf("count open tasks: %w", err)
	}
	loads := make(map[int64]Load, len(rows))
	for _, row := range rows {
		loads[row.MemberID] = Load{Open: row.Open, Next: &row.Next}
	}

	return loads, nil
}
