// Package portfolio lists everything a workspace is working on: its projects, with
// what happens in each of them now, and the meetings that may become one. What is
// in the list, in the search, and in every count is only what the person may see.
package portfolio

import (
	"context"
	"fmt"
	"strings"
	"unicode"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/pagination"

	"app/meetings"
	"app/models"
	"app/projects"
	"app/workspaces"
)

const (
	// PageSize is how much is listed at a time.
	PageSize = 20
	// MaxRefresh is the most that is read again at once, for a page that had it all.
	MaxRefresh = 1000
	// MaxSearch is the longest search. The client's is in features/projects/filters.ts.
	MaxSearch = 80
	// featured is how many projects that need the person come before the others.
	featured = 5
)

// View is which part of the list is wanted.
type View string

const (
	ViewAll View = "all"
	// ViewYours is the projects in which the person has something to do now.
	ViewYours View = "yours"
	// ViewPlanning is the meetings the person left open.
	ViewPlanning View = "planning"
)

// Filters is what the person asked for, already in range.
type Filters struct {
	Search string `json:"search"`
	View   View   `json:"view"`
	// Person is a member, or zero.
	Person int64 `json:"person"`
}

// NewFilters cleans what came in the address. What makes no sense is left out.
func NewFilters(search, view string, person int64) Filters {
	search = strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}

		return r
	}, search))
	if runes := []rune(search); len(runes) > MaxSearch {
		search = strings.TrimSpace(string(runes[:MaxSearch]))
	}
	filters := Filters{Search: search, View: ViewAll, Person: max(person, 0)}
	if view := View(view); view == ViewYours || view == ViewPlanning {
		filters.View = view
	}

	return filters
}

// Section is the group of the list that a row is in.
type Section string

const (
	// SectionYours needs the person.
	SectionYours  Section = "yours"
	SectionComing Section = "coming"
	// SectionPast is past its last day. It goes at the end of the ones on their way.
	SectionPast     Section = "past"
	SectionPlanning Section = "planning"
)

// sections are in the order of the list, and the database counts them from zero.
var sections = []Section{SectionYours, SectionComing, SectionPast, SectionPlanning}

// Row is a project of the list, or a meeting.
type Row struct {
	// Key tells a project from a meeting with the same ID.
	Key     string  `json:"key"`
	ID      int64   `json:"id"`
	Name    string  `json:"name"`
	Section Section `json:"section"`
	// EndsOn is nil for a meeting.
	EndsOn     *date.Date  `json:"endsOn"`
	Milestones []Milestone `json:"milestones"`
	// Now is the task that says what is happening, or nil.
	Now *Now `json:"now"`
	// Meeting is nil for a project.
	Meeting *Meeting `json:"meeting"`
}

// Milestone is a state ahead of a project.
type Milestone struct {
	Name string    `json:"name"`
	Day  date.Date `json:"day"`
}

// Stage is where a task is in time.
type Stage string

const (
	StageRunning Stage = "running"
	StageNext    Stage = "next"
	// StageOver is past its last day. Nothing says whether it was done.
	StageOver Stage = "over"
)

var stages = []Stage{StageRunning, StageNext, StageOver}

// Now is what someone does in a project.
type Now struct {
	Task  string `json:"task"`
	Stage Stage  `json:"stage"`
	// Day is when it starts, for the next one, and when it ends for any other.
	Day date.Date `json:"day"`
	// Person is nil when nobody does it.
	Person *projects.PersonView `json:"person"`
	// Found is a task shown because of its person, who was searched for or filtered.
	Found bool `json:"found"`
}

// Meeting is where a meeting stopped.
type Meeting struct {
	Status models.MeetingStatus `json:"status"`
	// Question is what it waits to hear, or empty.
	Question string `json:"question"`
}

// Counts is how many there are of each view, with the search and the person, and
// Total how many there are without them.
type Counts struct {
	All      int `json:"all"`
	Yours    int `json:"yours"`
	Planning int `json:"planning"`
	Total    int `json:"total"`
}

// Desk is the list as one person may see it.
type Desk struct {
	by      workspaces.Membership
	member  int64
	own     bool
	filters Filters
	today   date.Date
}

// Open returns the list of a person, with what they asked for. Whoever may not see
// the tasks of the others cannot ask for them either.
func Open(ctx context.Context, by workspaces.Membership, filters Filters) (*Desk, error) {
	member, err := workspaces.MemberOf(ctx, by)
	if err != nil {
		return nil, err
	}
	d := &Desk{by: by, member: member, filters: filters}
	if !by.Role.Manages() {
		workspace, err := workspaces.Get(ctx, by.WorkspaceID)
		if err != nil {
			return nil, err
		}
		d.own = workspace.TaskVisibility != models.VisibilityAll
	}
	if d.own {
		d.filters.Person = 0
	}
	if d.today, err = workspaces.Today(ctx, by.WorkspaceID); err != nil {
		return nil, err
	}

	return d, nil
}

// Filters is what is applied, which is not always what was asked for.
func (d *Desk) Filters() Filters { return d.filters }

// Today is the day it is in the workspace.
func (d *Desk) Today() date.Date { return d.today }

// Rows returns a page of the list. The order is decided by the day on which the
// person started reading it, so that midnight does not move what is ahead of them.
func (d *Desk) Rows(ctx context.Context, page pagination.Page) (*pagination.CursorPaginator[Row], error) {
	from := placeOf(page.Cursor, d.today)
	found, err := d.find(ctx, from, page.Size+1)
	if err != nil {
		return nil, err
	}
	var next pagination.Cursor
	if len(found) > page.Size {
		found = found[:page.Size]
		next = found[len(found)-1].place(from.today).cursor()
	}
	rows, err := d.describe(ctx, found)
	if err != nil {
		return nil, err
	}

	return pagination.NewCursor(rows, page, pagination.Cursor{}, next), nil
}

// Counts counts each view.
func (d *Desk) Counts(ctx context.Context) (Counts, error) {
	q := d.counting()
	counts, err := db.SelectOne[Counts](ctx, q.text(), q.values...)
	if err != nil {
		return Counts{}, fmt.Errorf("count the projects: %w", err)
	}

	return counts, nil
}

// People returns who the list can be filtered by: whoever has work in the projects
// the person sees, or nobody when they see only their own.
func (d *Desk) People(ctx context.Context) ([]projects.PersonView, error) {
	people := []projects.PersonView{}
	if d.own {
		return people, nil
	}
	q := d.working()
	working, err := db.Select[int64](ctx, q.text(), q.values...)
	if err != nil {
		return nil, fmt.Errorf("list who has work: %w", err)
	}
	team, err := d.team(ctx)
	if err != nil {
		return nil, err
	}
	for _, member := range working {
		if person := team[member]; person != nil {
			people = append(people, *person)
		}
	}

	return people, nil
}

func (d *Desk) team(ctx context.Context) (map[int64]*projects.PersonView, error) {
	members, err := workspaces.Members(ctx, d.by.WorkspaceID)
	if err != nil {
		return nil, err
	}
	team := make(map[int64]*projects.PersonView, len(members))
	for _, person := range members {
		team[person.ID] = &projects.PersonView{
			ID: person.ID, Name: person.Name, You: person.ID == d.member, AvatarColor: person.AvatarColor, AvatarURL: person.AvatarURL,
		}
	}

	return team, nil
}

// describe adds to the rows what is in other tables, with one query for each.
func (d *Desk) describe(ctx context.Context, found []row) ([]Row, error) {
	rows := make([]Row, len(found))
	var projectIDs, meetingIDs []int64
	for _, row := range found {
		if row.Meeting {
			meetingIDs = append(meetingIDs, row.ID)
		} else {
			projectIDs = append(projectIDs, row.ID)
		}
	}
	milestones, err := d.milestones(ctx, projectIDs)
	if err != nil {
		return nil, err
	}
	questions := map[int64]string{}
	if len(meetingIDs) > 0 {
		if questions, err = meetings.Questions(ctx, d.by.WorkspaceID, meetingIDs); err != nil {
			return nil, err
		}
	}
	team := map[int64]*projects.PersonView{}
	if len(projectIDs) > 0 {
		if team, err = d.team(ctx); err != nil {
			return nil, err
		}
	}

	for i, row := range found {
		rows[i] = Row{
			Key: fmt.Sprintf("project-%d", row.ID), ID: row.ID, Name: row.Name, Section: sections[row.Section], EndsOn: row.EndsOn,
			Milestones: []Milestone{},
		}
		if row.Meeting {
			rows[i].Key = fmt.Sprintf("meeting-%d", row.ID)
			rows[i].Meeting = &Meeting{Status: models.MeetingStatus(row.Status), Question: questions[row.ID]}

			continue
		}
		for _, milestone := range milestones[row.ID] {
			// The one of the last day is the end itself.
			if milestone.Day.Before(*row.EndsOn) {
				rows[i].Milestones = append(rows[i].Milestones, milestone)
			}
		}
		if row.Task == nil {
			continue
		}
		now := Now{Task: *row.Task, Stage: stages[*row.Stage], Day: *row.Day, Found: row.Found}
		if row.MemberID != nil {
			now.Person = team[*row.MemberID]
		}
		rows[i].Now = &now
	}

	return rows, nil
}

func (d *Desk) milestones(ctx context.Context, projectIDs []int64) (map[int64][]Milestone, error) {
	ahead := map[int64][]Milestone{}
	if len(projectIDs) == 0 {
		return ahead, nil
	}
	found, err := model.Query[models.ProjectMilestone]().Where("workspace_id", "=", d.by.WorkspaceID).
		WhereIn("project_id", projectIDs).Where("reached_on", ">", d.today).
		OrderBy("reached_on").OrderBy("id").Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("list milestones: %w", err)
	}
	for _, milestone := range found {
		ahead[milestone.ProjectID] = append(ahead[milestone.ProjectID], Milestone{Name: milestone.Name, Day: milestone.ReachedOn})
	}

	return ahead, nil
}
