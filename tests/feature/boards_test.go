package feature_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/kanban"
	"app/models"
	"app/projects"
	"app/tests"
	"app/workspaces"
)

// agreed is a project of the workspace, without going through a meeting.
func agreed(t *testing.T, client *laraveltest.Client, workspace models.Workspace, by models.User, name string, tasks ...projects.DraftTask) int64 {
	t.Helper()
	ctx := client.Context()
	meeting := models.Meeting{
		WorkspaceID: workspace.ID, UserID: by.ID, CreationKey: name,
		Goal: name, Status: models.MeetingApproved, Round: 1, QuestionLimit: 9, State: db.NewJSON(models.MeetingState{}),
	}
	if err := model.Create(ctx, &meeting); err != nil {
		t.Fatal(err)
	}
	id, err := projects.Create(ctx, workspace.ID, projects.Draft{
		MeetingID: meeting.ID, Name: name, Goal: name, EndLabel: "No ar", StartsOn: day(2027, 1, 4), EndsOn: day(2027, 2, 26), Tasks: tasks,
	})
	if err != nil {
		t.Fatal(err)
	}

	return id
}

func todo(key, title string, member int64, starts, ends date.Date, after ...string) projects.DraftTask {
	return projects.DraftTask{Key: key, Title: title, MemberID: member, StartsOn: starts, EndsOn: ends, After: after}
}

func titles(tasks []projects.TaskView) []string {
	names := make([]string, len(tasks))
	for i, task := range tasks {
		names[i] = task.Title
	}

	return names
}

// shop is a workspace with two projects: Rui works in the first only.
type shop struct {
	client        *laraveltest.Client
	owner, rui    models.User
	workspace     models.Workspace
	ruiID         int64
	winter, store int64
}

func openShop(t *testing.T) shop {
	t.Helper()
	client := tests.New(t)
	client.TravelTo(monday)
	owner, workspace := member(t, client, models.RoleOwner)
	rui, _ := member(t, client, models.RoleOperator, workspace)
	s := shop{client: client, owner: owner, rui: rui, workspace: workspace, ruiID: memberID(t, client, workspace, rui)}
	boss := memberID(t, client, workspace, owner)
	s.winter = agreed(t, client, workspace, owner, "Inverno",
		todo("photos", "Fotografar", s.ruiID, day(2027, 1, 11), day(2027, 1, 15), "list"),
		todo("list", "Fechar a lista", boss, day(2027, 1, 4), day(2027, 1, 8)),
		todo("page", "Montar a página", s.ruiID, day(2027, 1, 18), day(2027, 1, 22), "photos"),
	)
	s.store = agreed(t, client, workspace, owner, "Reforma da loja", todo("paint", "Pintar", boss, day(2027, 1, 4), day(2027, 1, 5)))

	return s
}

func (s shop) let(t *testing.T, visibility models.TaskVisibility) {
	t.Helper()
	_, err := model.Query[models.Workspace]().Where("id", "=", s.workspace.ID).
		Update(s.client.Context(), db.Values{"task_visibility": visibility})
	if err != nil {
		t.Fatal(err)
	}
}

func (s shop) board(t *testing.T, person models.User, role models.Role, project int64) (projects.Board, error) {
	t.Helper()

	return projects.Show(s.client.Context(), workspaces.Membership{WorkspaceID: s.workspace.ID, UserID: person.ID, Role: role}, project)
}

func TestTheBoardKeepsTheColumnsItStartedWith(t *testing.T) {
	s := openShop(t)
	s.client.ActingAs(&s.owner).PutJSON("/settings/kanban", board(column("review", "Conferir", "#2380f5"))).AssertNoContent()

	board, err := s.board(t, s.owner, models.RoleOwner, s.winter)
	if err != nil {
		t.Fatal(err)
	}
	if board.Columns[0].Place != kanban.PlaceTodo || len(board.Columns) != 3 || board.Columns[2].Place != kanban.PlaceDone {
		t.Errorf("columns = %+v", board.Columns)
	}
	if got := titles(board.Tasks); !slices.Equal(got, []string{"Fechar a lista", "Fotografar", "Montar a página"}) {
		t.Errorf("tasks = %q", got)
	}
	if board.Next != board.Tasks[0].ID || board.Today != day(2027, 1, 4) || len(board.People) != 2 {
		t.Errorf("board = %+v", board)
	}
	for _, column := range board.Columns {
		if column.Place != kanban.PlaceDone {
			continue
		}
		_, err := model.Query[models.Task]().Where("id", "=", board.Tasks[0].ID).Update(s.client.Context(), db.Values{"column_id": column.ID})
		if err != nil {
			t.Fatal(err)
		}
	}
	if board, err = s.board(t, s.owner, models.RoleOwner, s.winter); err != nil || board.Next != board.Tasks[1].ID {
		t.Errorf("the next one is %d, %v", board.Next, err)
	}
}

func TestAnOperatorSeesTheirProjectsAndTheTasksTheWorkspaceLets(t *testing.T) {
	s := openShop(t)
	operator := s.client.ActingAs(&s.rui)

	operator.Get("/projects").AssertOK().AssertInertia("Projects").AssertSee("Inverno").AssertDontSee("Reforma da loja").
		AssertPropMissing("meetings").AssertPropMissing("maestroName")
	operator.Get(fmt.Sprintf("/projects/%d", s.store)).AssertNotFound()

	s.let(t, models.VisibilityOwn)
	board, err := s.board(t, s.rui, models.RoleOperator, s.winter)
	if err != nil {
		t.Fatal(err)
	}
	if got := titles(board.Tasks); !slices.Equal(got, []string{"Fotografar", "Montar a página"}) || len(board.People) != 1 || !board.People[0].You {
		t.Errorf("tasks %q of %+v", got, board.People)
	}
	operator.Get(fmt.Sprintf("/projects/%d", s.winter)).AssertOK().AssertInertia("Project").AssertDontSee("Fechar a lista")

	s.let(t, models.VisibilityAll)
	if board, err = s.board(t, s.rui, models.RoleOperator, s.winter); err != nil || len(board.Tasks) != 3 {
		t.Errorf("tasks %q, %v", titles(board.Tasks), err)
	}
	// Seeing every task is not seeing the projects they are not in.
	if _, err = s.board(t, s.rui, models.RoleOperator, s.store); !errors.Is(err, projects.ErrNotFound) {
		t.Errorf("error = %v", err)
	}
}

func TestAProjectIsOfItsWorkspaceAlone(t *testing.T) {
	s := openShop(t)
	stranger, other := member(t, s.client, models.RoleOwner)
	path := fmt.Sprintf("/projects/%d", s.winter)

	s.client.WithoutRedirects().Get(path).AssertRedirectToRoute("login")
	client := s.client.ActingAs(&stranger)
	client.Get(path).AssertNotFound()
	client.Get("/projects/none").AssertNotFound()
	client.Get("/projects").AssertOK().AssertDontSee("Inverno")
	if loads, err := projects.Workload(s.client.Context(), other.ID); err != nil || len(loads) != 0 {
		t.Errorf("loads = %v, %v", loads, err)
	}
	if id, err := projects.MadeFrom(s.client.Context(), other.ID, 1); err != nil || id != 0 {
		t.Errorf("made %d, %v", id, err)
	}
}

func TestRemovingSomeoneLeavesTheirTasksWithoutAPerson(t *testing.T) {
	s := openShop(t)

	loads, err := projects.Workload(s.client.Context(), s.workspace.ID)
	if err != nil || loads[s.ruiID].Open != 2 || *loads[s.ruiID].Next != day(2027, 1, 15) {
		t.Fatalf("loads = %+v, %v", loads, err)
	}
	s.client.ActingAs(&s.owner).DeleteJSON(place(t, s.client, s.workspace, s.rui), nil).AssertNoContent()
	board, err := s.board(t, s.owner, models.RoleOwner, s.winter)
	if err != nil {
		t.Fatal(err)
	}
	if len(board.Tasks) != 3 || board.Tasks[1].PersonID != nil || board.Tasks[2].PersonID != nil || board.Tasks[0].PersonID == nil {
		t.Errorf("tasks = %+v", board.Tasks)
	}
	if loads, err = projects.Workload(s.client.Context(), s.workspace.ID); err != nil || len(loads) != 1 {
		t.Errorf("loads = %+v, %v", loads, err)
	}
}

func TestTheProjectsComeAPageAtATime(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	for i := range projects.PageSize + 1 {
		agreed(t, client, workspace, owner, fmt.Sprintf("Projeto %0*d", i+1, i))
	}
	by := workspaces.Membership{WorkspaceID: workspace.ID, UserID: owner.ID, Role: models.RoleOwner}

	first := client.ActingAs(&owner).Get("/projects").AssertOK()
	first.AssertProp("projects.data.0.endLabel", "No ar").AssertProp(fmt.Sprintf("projects.data.%d.endLabel", projects.PageSize-1), "No ar").
		AssertPropMissing(fmt.Sprintf("projects.data.%d", projects.PageSize))
	if _, err := projects.Show(client.Context(), by, 0); !errors.Is(err, projects.ErrNotFound) {
		t.Errorf("error = %v", err)
	}
}

func TestTheDatabaseKeepsAProjectTogether(t *testing.T) {
	s := openShop(t)
	board, err := s.board(t, s.owner, models.RoleOwner, s.winter)
	if err != nil {
		t.Fatal(err)
	}
	store, err := s.board(t, s.owner, models.RoleOwner, s.store)
	if err != nil {
		t.Fatal(err)
	}
	foreign := s.client.Create(factories.Workspace)
	outsider, _ := member(t, s.client, models.RoleOperator, foreign)
	outsiderID := memberID(t, s.client, foreign, outsider)
	task := models.Task{
		WorkspaceID: s.workspace.ID, ProjectID: s.winter, ColumnID: board.Columns[0].ID, Title: "Outra",
		StartsOn: day(2027, 1, 4), EndsOn: day(2027, 1, 4), Position: 9,
	}
	for rule, change := range map[string]func(*models.Task){
		"tasks_workspace_id_project_id_foreign":           func(task *models.Task) { task.WorkspaceID = foreign.ID },
		"tasks_workspace_id_project_id_column_id_foreign": func(task *models.Task) { task.ColumnID = store.Columns[0].ID },
		"tasks_member_foreign":                            func(task *models.Task) { task.MemberID = &outsiderID },
		"tasks_title_check":                               func(task *models.Task) { task.Title = "" },
		"tasks_dates_check":                               func(task *models.Task) { task.EndsOn = day(2027, 1, 3) },
	} {
		wrong := task
		change(&wrong)
		rejects(t, s.client.Context(), rule, func(ctx context.Context) error { return model.Create(ctx, &wrong) })
	}
	waits := func(project, first, second int64) func(context.Context) error {
		return func(ctx context.Context) error {
			return model.Create(ctx, &models.TaskDependency{WorkspaceID: s.workspace.ID, ProjectID: project, TaskID: first, DependsOnID: second})
		}
	}
	one, two := board.Tasks[0].ID, board.Tasks[1].ID
	rejects(t, s.client.Context(), "task_dependencies_self_check", waits(s.winter, one, one))
	rejects(t, s.client.Context(), "task_dependencies_workspace_id_project_id_depends_on_id_foreign", waits(s.winter, one, store.Tasks[0].ID))
	rejects(t, s.client.Context(), "task_dependencies_task_id_depends_on_id_unique", waits(s.winter, two, one))
	project, err := model.Query[models.Project]().Where("id", "=", s.winter).Sole(s.client.Context())
	if err != nil {
		t.Fatal(err)
	}
	rejects(t, s.client.Context(), "projects_workspace_id_meeting_id_unique", func(ctx context.Context) error {
		again := project
		again.ID = 0

		return model.Create(ctx, &again)
	})
}

func TestTheScriptGoesFromTheGoalToTheBoard(t *testing.T) {
	s := scripted(t, "Quero reformar a loja da praia.")
	s.answer(map[string]any{"number": 24}).AssertNoContent()
	s.answer(map[string]any{"option": 1, "number": 10}).AssertNoContent()
	s.answer(map[string]any{"person": s.view().Turn.People[0].ID}).AssertNoContent()
	s.answer(map[string]any{"date": "2027-02-19"}).AssertNoContent()
	s.expects(models.TurnClose)
	s.build()

	first := s.plan()
	s.adjust("Vou sair de férias.")
	change := s.plan()
	if change.Change == nil || change.Change.Status != models.PlanReady || len(change.Absences) == 0 {
		t.Fatalf("change = %+v, absences %+v", change.Change, change.Absences)
	}
	s.client.PutJSON(s.path("plans", change.ID), nil).AssertNoContent()
	s.adjust("Preciso de mais tempo.")
	late := s.plan()
	if late.Late == nil || !late.Kept {
		t.Fatalf("late = %+v", late)
	}
	s.client.DeleteJSON(s.path("plans"), nil).AssertNoContent()
	plan := s.plan()
	if plan.ID != change.ID || plan.ID == first.ID {
		t.Errorf("the plan is %d, after %d and %d", plan.ID, first.ID, change.ID)
	}
	id := s.client.PostJSON(s.path("approval"), seen(plan)).AssertOK().JSON[map[string]int64]()["project"]
	s.client.Get(fmt.Sprintf("/projects/%d", id)).AssertOK().AssertInertia("Project").AssertProp("board.id", float64(id))
}
