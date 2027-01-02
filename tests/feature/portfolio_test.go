package feature_test

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"go.laravel.com"
	"go.laravel.com/broadcast"
	"go.laravel.com/broadcasttest"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/pagination"

	"app/models"
	"app/portfolio"
	"app/projects"
	"app/tests"
	"app/workspaces"
)

// studio is a workspace with an owner and two operators, on Monday, January 4.
type studio struct {
	client             *laraveltest.Client
	workspace          models.Workspace
	ana, bia, renato   models.User
	anaID, biaID, rafa int64
	made               int
}

func openStudio(t *testing.T, with ...laraveltest.Option) *studio {
	t.Helper()
	client := tests.New(t, with...)
	client.TravelTo(monday)
	s := &studio{client: client}
	s.ana, s.workspace = member(t, client, models.RoleOwner)
	s.bia, _ = member(t, client, models.RoleOperator, s.workspace)
	s.renato, _ = member(t, client, models.RoleOperator, s.workspace)
	s.anaID, s.biaID, s.rafa = s.named(t, s.ana, "Ana Dias"), s.named(t, s.bia, "Bia Souza"), s.named(t, s.renato, "Renato Gonçalves")

	return s
}

func (s *studio) named(t *testing.T, user models.User, name string) int64 {
	t.Helper()
	if _, err := model.Query[models.User]().Where("id", "=", user.ID).Update(s.client.Context(), db.Values{"name": name}); err != nil {
		t.Fatal(err)
	}

	return memberID(t, s.client, s.workspace, user)
}

// project makes one that ends on the given day.
func (s *studio) project(t *testing.T, name string, ends date.Date, tasks ...projects.DraftTask) int64 {
	t.Helper()
	s.made++
	id := agreed(t, s.client, s.workspace, s.ana, fmt.Sprintf("%s %d", name, s.made), tasks...)
	_, err := model.Query[models.Project]().Where("id", "=", id).
		Update(s.client.Context(), db.Values{"name": name, "starts_on": day(2026, 12, 1), "ends_on": ends})
	if err != nil {
		t.Fatal(err)
	}

	return id
}

// meeting leaves one open, with what it waits to hear.
func (s *studio) meeting(t *testing.T, by models.User, goal, question string) int64 {
	t.Helper()
	s.made++
	meeting := models.Meeting{
		WorkspaceID: s.workspace.ID, UserID: by.ID, CreationKey: fmt.Sprint("open-", s.made), Goal: goal,
		Status: models.MeetingAsking, Round: 1, QuestionLimit: 9, State: db.NewJSON(models.MeetingState{}),
	}
	if err := model.Create(s.client.Context(), &meeting); err != nil {
		t.Fatal(err)
	}
	if err := model.Create(s.client.Context(), &models.MeetingTurn{
		WorkspaceID: s.workspace.ID, MeetingID: meeting.ID, Position: 1, Kind: models.TurnText, Content: db.NewJSON(models.TurnContent{Question: question}),
	}); err != nil {
		t.Fatal(err)
	}

	return meeting.ID
}

func (s *studio) desk(t *testing.T, user models.User, role models.Role, filters portfolio.Filters) *portfolio.Desk {
	t.Helper()
	desk, err := portfolio.Open(s.client.Context(), workspaces.Membership{WorkspaceID: s.workspace.ID, UserID: user.ID, Role: role}, filters)
	if err != nil {
		t.Fatal(err)
	}

	return desk
}

// list reads the whole list, a few at a time.
func (s *studio) list(t *testing.T, desk *portfolio.Desk, size int) []portfolio.Row {
	t.Helper()
	var all []portfolio.Row
	page := pagination.Page{Size: size}
	for {
		rows, err := desk.Rows(s.client.Context(), page)
		if err != nil {
			t.Fatal(err)
		}
		all = append(all, rows.Items()...)
		if !rows.HasMorePages() {
			return all
		}
		page.Cursor = rows.NextCursor()
	}
}

func (s *studio) counts(t *testing.T, desk *portfolio.Desk) portfolio.Counts {
	t.Helper()
	counts, err := desk.Counts(s.client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return counts
}

func (s *studio) let(t *testing.T, visibility models.TaskVisibility) {
	t.Helper()
	_, err := model.Query[models.Workspace]().Where("id", "=", s.workspace.ID).
		Update(s.client.Context(), db.Values{"task_visibility": visibility})
	if err != nil {
		t.Fatal(err)
	}
}

func search(text string) portfolio.Filters { return portfolio.NewFilters(text, "", 0) }

// placed writes each row as its group and its name.
func placed(rows []portfolio.Row) []string {
	lines := make([]string, len(rows))
	for i, row := range rows {
		lines[i] = string(row.Section) + " " + row.Name
	}

	return lines
}

func same(t *testing.T, got []portfolio.Row, want ...string) {
	t.Helper()
	if !slices.Equal(placed(got), want) {
		t.Errorf("list = %q, want %q", placed(got), want)
	}
}

func TestTheListPutsFirstWhatNeedsThePerson(t *testing.T) {
	s := openStudio(t)
	mine := func(key string, ends date.Date) projects.DraftTask {
		return todo(key, "Minha "+key, s.anaID, day(2027, 1, 4), ends)
	}
	s.project(t, "Vencido há pouco", day(2027, 1, 3))
	s.project(t, "Vencido há muito", day(2026, 12, 20), todo("x", "Textos", s.biaID, day(2026, 12, 1), day(2026, 12, 20)))
	s.project(t, "Empate um", day(2027, 3, 1))
	s.project(t, "Empate dois", day(2027, 3, 1))
	s.project(t, "Mais cedo", day(2027, 2, 1), mine("later", day(2027, 1, 20)))
	for i := range 5 {
		// The two with the same day go by their ID.
		s.project(t, fmt.Sprintf("Meu %d", i), day(2027, 4, 1), mine("now", day(2027, 1, 6+i/2)))
	}
	s.project(t, "Ainda não", day(2027, 1, 30), todo("n", "Minha depois", s.anaID, day(2027, 1, 14), day(2027, 1, 20)))
	s.meeting(t, s.ana, "Abrir em Santos", "Quando?")
	s.meeting(t, s.ana, "Loja online", "Onde?")
	s.meeting(t, s.bia, "De outra pessoa", "Como?")

	all := s.list(t, s.desk(t, s.ana, models.RoleOwner, search("")), 3)
	same(t, all, "yours Meu 0", "yours Meu 1", "yours Meu 2", "yours Meu 3", "yours Meu 4",
		"coming Ainda não", "coming Mais cedo", "coming Empate um", "coming Empate dois",
		"past Vencido há pouco", "past Vencido há muito", "planning Loja online", "planning Abrir em Santos")
	if got := *all[11].Meeting; got.Question != "Onde?" || got.Status != models.MeetingAsking || all[11].EndsOn != nil || all[11].Now != nil {
		t.Errorf("meeting = %+v", all[11])
	}

	// The sixth is with the others, and the view of the person has them all.
	same(t, s.list(t, s.desk(t, s.ana, models.RoleOwner, portfolio.NewFilters("", "yours", 0)), 4),
		"yours Meu 0", "yours Meu 1", "yours Meu 2", "yours Meu 3", "yours Meu 4", "yours Mais cedo")
	same(t, s.list(t, s.desk(t, s.ana, models.RoleOwner, portfolio.NewFilters("", "planning", 0)), 1),
		"planning Loja online", "planning Abrir em Santos")
	if got := s.counts(t, s.desk(t, s.ana, models.RoleOwner, search(""))); got != (portfolio.Counts{All: 13, Yours: 6, Planning: 2, Total: 13}) {
		t.Errorf("counts = %+v", got)
	}
}

func TestARowSaysWhatHappensNow(t *testing.T) {
	s := openStudio(t)
	ends := day(2027, 3, 1)
	s.project(t, "a dois ao mesmo tempo", ends,
		todo("slow", "Lento", s.biaID, day(2027, 1, 1), day(2027, 1, 20)), todo("quick", "Rápido", s.rafa, day(2027, 1, 4), day(2027, 1, 12)))
	s.project(t, "b ninguém começou", ends,
		todo("second", "Segunda", s.biaID, day(2027, 1, 18), day(2027, 1, 19)), todo("first", "Primeira", s.rafa, day(2027, 1, 14), day(2027, 1, 30)))
	s.project(t, "c sem responsável", ends, todo("one", "Textos", 0, day(2027, 1, 4), day(2027, 1, 4)))
	s.project(t, "d entre uma e outra", ends,
		todo("gone", "Passou", s.biaID, day(2026, 12, 1), day(2027, 1, 3)), todo("next", "Próxima", s.biaID, day(2027, 1, 5), day(2027, 1, 6)))
	s.project(t, "e tudo passou", ends,
		todo("older", "Antes", s.biaID, day(2026, 12, 1), day(2026, 12, 10)), todo("last", "Por último", s.rafa, day(2026, 12, 1), day(2026, 12, 30)))
	done := s.project(t, "f tudo pronto", ends, todo("one", "Feita", s.biaID, day(2027, 1, 4), day(2027, 1, 9)))
	s.project(t, "g sem tarefa", ends)
	finish(t, s.client, done)

	want := map[string]string{
		"a": "Rápido running 2027-01-12 Renato Gonçalves", "b": "Primeira next 2027-01-14 Renato Gonçalves", "c": "Textos running 2027-01-04 -",
		"d": "Próxima next 2027-01-05 Bia Souza", "e": "Por último over 2026-12-30 Renato Gonçalves", "f": "", "g": "",
	}
	rows := s.list(t, s.desk(t, s.ana, models.RoleOwner, search("")), 20)
	if len(rows) != len(want) {
		t.Fatalf("list = %q", placed(rows))
	}
	for _, row := range rows {
		if got := happens(row.Now); got != want[row.Name[:1]] {
			t.Errorf("%s: %q, want %q", row.Name, got, want[row.Name[:1]])
		}
	}
}

// finish puts every task of a project in the last column.
func finish(t *testing.T, client *laraveltest.Client, project int64) {
	t.Helper()
	_, err := db.Exec(client.Context(), `update tasks set column_id = c.id from project_columns c
		where c.project_id = tasks.project_id and c.place = 'done' and tasks.project_id = ?`, project)
	if err != nil {
		t.Fatal(err)
	}
}

func happens(now *portfolio.Now) string {
	if now == nil {
		return ""
	}
	who := "-"
	if now.Person != nil {
		who = now.Person.Name
	}
	text := fmt.Sprintf("%s %s %s %s", now.Task, now.Stage, now.Day, who)
	if now.Found {
		text += " (found)"
	}

	return text
}

func TestOnlyWhatIsAheadIsOnThePath(t *testing.T) {
	s := openStudio(t)
	id := s.project(t, "Inverno", day(2027, 2, 26))
	for name, reached := range map[string]date.Date{
		"Hoje mesmo": day(2027, 1, 4), "Fotos prontas": day(2027, 2, 12), "Lista fechada": day(2027, 1, 12), "No ar": day(2027, 2, 26),
	} {
		err := model.Create(s.client.Context(), &models.ProjectMilestone{WorkspaceID: s.workspace.ID, ProjectID: id, Name: name, ReachedOn: reached})
		if err != nil {
			t.Fatal(err)
		}
	}
	s.project(t, "Sem marcos", day(2027, 2, 27))

	rows := s.list(t, s.desk(t, s.ana, models.RoleOwner, search("")), 20)
	want := []portfolio.Milestone{{Name: "Lista fechada", Day: day(2027, 1, 12)}, {Name: "Fotos prontas", Day: day(2027, 2, 12)}}
	if !slices.Equal(rows[0].Milestones, want) || rows[1].Milestones == nil || len(rows[1].Milestones) != 0 {
		t.Errorf("milestones = %+v and %+v", rows[0].Milestones, rows[1].Milestones)
	}
}

func TestTheSearchFindsProjectsAndPeople(t *testing.T) {
	s := openStudio(t)
	ends := day(2027, 3, 1)
	s.project(t, "Campanha de Páscoa", ends,
		todo("list", "Lista", s.anaID, day(2027, 1, 4), day(2027, 1, 5)), todo("photos", "Fotos", s.rafa, day(2027, 1, 11), day(2027, 1, 15)))
	s.project(t, "100% algodão", ends, todo("one", "Etiquetas", s.biaID, day(2027, 1, 4), day(2027, 1, 8)))
	s.project(t, "Coleção_nova", ends)
	s.meeting(t, s.ana, "Páscoa do ano que vem", "Quando?")

	for text, want := range map[string][]string{
		"pascoa":                 {"yours Campanha de Páscoa", "planning Páscoa do ano que vem"},
		"  PÁSCOA ":              {"yours Campanha de Páscoa", "planning Páscoa do ano que vem"},
		"colecao":                {"coming Coleção_nova"},
		"%":                      {"coming 100% algodão"},
		"_":                      {"coming Coleção_nova"},
		"a%o":                    {},
		"goncalves":              {"yours Campanha de Páscoa"},
		"bia":                    {"coming 100% algodão"},
		"nada disso":             {},
		"'; drop table tasks;--": {},
	} {
		desk := s.desk(t, s.ana, models.RoleOwner, search(text))
		rows := s.list(t, desk, 20)
		same(t, rows, want...)
		if counts := s.counts(t, desk); counts.All != len(want) || counts.Total != 4 {
			t.Errorf("%q counts %+v", text, counts)
		}
	}

	// Found by a person, it says what that person does. By its name, what happens now.
	by := func(filters portfolio.Filters) string {
		return happens(s.list(t, s.desk(t, s.ana, models.RoleOwner, filters), 20)[0].Now)
	}
	if got := by(search("renato")); got != "Fotos next 2027-01-11 Renato Gonçalves (found)" {
		t.Errorf("found %q", got)
	}
	if got := by(search("campanha")); got != "Lista running 2027-01-05 Ana Dias" {
		t.Errorf("found %q", got)
	}
	if got := by(portfolio.NewFilters("campanha", "yours", s.rafa)); got != "Fotos next 2027-01-11 Renato Gonçalves (found)" {
		t.Errorf("found %q", got)
	}
	filtered := s.desk(t, s.ana, models.RoleOwner, portfolio.NewFilters("", "", s.biaID))
	same(t, s.list(t, filtered, 20), "coming 100% algodão")
	if got := s.counts(t, filtered); got != (portfolio.Counts{All: 1, Total: 4}) {
		t.Errorf("counts = %+v", got)
	}
	people, err := filtered.People(s.client.Context())
	if err != nil || len(people) != 3 || people[0].Name != "Ana Dias" || !people[0].You || people[2].Name != "Renato Gonçalves" {
		t.Errorf("people = %+v, %v", people, err)
	}
}

func TestWhatIsAskedOfTheListIsCleaned(t *testing.T) {
	long := strings.Repeat("ã", portfolio.MaxSearch+5)
	for _, c := range []struct {
		search, view string
		person       int64
		want         portfolio.Filters
	}{
		{" Inverno\x00\n ", "yours", 3, portfolio.Filters{Search: "Inverno", View: portfolio.ViewYours, Person: 3}},
		{long, "planning", 0, portfolio.Filters{Search: long[:portfolio.MaxSearch*len("ã")], View: portfolio.ViewPlanning}},
		{"", "late", -1, portfolio.Filters{View: portfolio.ViewAll}},
	} {
		if got := portfolio.NewFilters(c.search, c.view, c.person); got != c.want {
			t.Errorf("filters = %+v, want %+v", got, c.want)
		}
	}
}

func TestTheListIsOfItsWorkspaceAlone(t *testing.T) {
	s := openStudio(t)
	s.project(t, "Nosso", day(2027, 3, 1), todo("one", "Textos", s.biaID, day(2027, 1, 4), day(2027, 1, 8)))
	stranger, other := member(t, s.client, models.RoleOwner)
	theirs := &studio{client: s.client, workspace: other, ana: stranger}
	theirs.anaID = theirs.named(t, stranger, "Bia Estranha")
	theirs.project(t, "Deles", day(2027, 2, 1), todo("one", "Segredo", theirs.anaID, day(2027, 1, 4), day(2027, 1, 8)))
	theirs.meeting(t, stranger, "Plano deles", "Quando?")
	// Ana is in both, and a meeting of hers there is not a meeting of hers here.
	join(t, s.client, s.ana, models.RoleAdmin, other)
	theirs.meeting(t, s.ana, "Minha em outro lugar", "Quando?")

	for _, text := range []string{"", "bia", "deles", "minha"} {
		for _, row := range s.list(t, s.desk(t, s.ana, models.RoleOwner, search(text)), 20) {
			if row.Name != "Nosso" {
				t.Errorf("%q shows %q", text, row.Name)
			}
		}
	}
	desk := s.desk(t, s.ana, models.RoleOwner, portfolio.NewFilters("", "", theirs.anaID))
	same(t, s.list(t, desk, 20))
	if got := s.counts(t, desk); got != (portfolio.Counts{Total: 1}) {
		t.Errorf("counts = %+v", got)
	}
	if people, err := desk.People(s.client.Context()); err != nil || len(people) != 1 || people[0].Name != "Bia Souza" {
		t.Errorf("people = %+v, %v", people, err)
	}
}

func TestAnOperatorFindsOnlyWhatTheyMaySee(t *testing.T) {
	s := openStudio(t)
	ends := day(2027, 3, 1)
	s.project(t, "Inverno", ends,
		todo("list", "Lista", s.biaID, day(2027, 1, 4), day(2027, 1, 5)), todo("photos", "Fotos", s.rafa, day(2027, 1, 11), day(2027, 1, 15)))
	s.project(t, "Vitrine", ends, todo("one", "Medidas", s.biaID, day(2027, 1, 4), day(2027, 1, 8)))
	s.meeting(t, s.renato, "Antes de mudar de papel", "Quando?")
	desk := func(filters portfolio.Filters) *portfolio.Desk {
		return s.desk(t, s.renato, models.RoleOperator, filters)
	}

	s.let(t, models.VisibilityOwn)
	for _, text := range []string{"bia", "souza", "lista", "vitrine", "antes"} {
		same(t, s.list(t, desk(search(text)), 20))
		if got := s.counts(t, desk(search(text))); got != (portfolio.Counts{Total: 1}) {
			t.Errorf("%q counts %+v", text, got)
		}
	}
	rows := s.list(t, desk(search("")), 20)
	same(t, rows, "coming Inverno")
	if got := happens(rows[0].Now); got != "Fotos next 2027-01-11 Renato Gonçalves" {
		t.Errorf("now = %q", got)
	}
	// Asking for a person is as if nobody asked, so that the answer says nothing.
	colleague := desk(portfolio.NewFilters("", "", s.biaID))
	same(t, s.list(t, colleague, 20), "coming Inverno")
	if people, err := colleague.People(s.client.Context()); err != nil || len(people) != 0 || colleague.Filters().Person != 0 {
		t.Errorf("people = %+v of %+v, %v", people, colleague.Filters(), err)
	}

	s.let(t, models.VisibilityAll)
	rows = s.list(t, desk(search("bia")), 20)
	same(t, rows, "coming Inverno")
	if got := happens(rows[0].Now); got != "Lista running 2027-01-05 Bia Souza (found)" {
		t.Errorf("now = %q", got)
	}
	// Seeing every task is not seeing the projects they are not in.
	same(t, s.list(t, desk(search("vitrine")), 20))
	same(t, s.list(t, desk(portfolio.NewFilters("", "planning", 0)), 20))
	if people, err := desk(search("")).People(s.client.Context()); err != nil || len(people) != 2 {
		t.Errorf("people = %+v, %v", people, err)
	}
}

func TestThePageSendsTheListAsItWasAskedFor(t *testing.T) {
	s := openStudio(t)
	s.project(t, "Inverno", day(2027, 3, 1), todo("photos", "Fotos", s.rafa, day(2027, 1, 4), day(2027, 1, 15)))
	s.project(t, "Vitrine", day(2027, 3, 1))

	s.client.ActingAs(&s.ana).Get("/projects?search="+url.QueryEscape("RENATO")+"&view=late").AssertOK().
		AssertProp("filters.search", "RENATO").AssertProp("filters.view", "all").AssertProp("today", "2027-01-04").
		AssertPropCount("projects.data", 1).AssertProp("projects.data.0.name", "Inverno").AssertProp("projects.data.0.now.found", true).
		AssertProp("counts.all", 1).AssertProp("counts.total", 2).AssertPropCount("people", 1).AssertProp("maestroName", "Tom")
	s.client.ActingAs(&s.renato).Get("/projects").AssertOK().AssertPropCount("projects.data", 1).
		AssertProp("counts.total", 1).AssertPropCount("people", 0).AssertPropMissing("maestroName").AssertPropMissing("dictation")
}

func TestWhatIsSearchedForIsNotLogged(t *testing.T) {
	logs := &logBuffer{}
	logger := slog.New(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	s := openStudio(t, laraveltest.OptionFunc(func(_ testing.TB, options *laravel.Options) { options.Logger = logger }))

	s.client.ActingAs(&s.ana).Get("/projects?search=segredinho").AssertOK()
	s.client.ActingAs(&s.ana).Get("/projects?search=segredinho&person=x")
	if output := logs.String(); strings.Contains(output, "segredinho") || !strings.Contains(output, "/projects") {
		t.Errorf("logged: %s", output)
	}
}

func TestAnApprovedPlanTellsWhoeverHasTheListOpen(t *testing.T) {
	s := openStudio(t)
	sent := broadcasttest.New(s.client)
	s.project(t, "Inverno", day(2027, 3, 1),
		todo("list", "Lista", s.anaID, day(2027, 1, 4), day(2027, 1, 5)), todo("photos", "Fotos", s.rafa, day(2027, 1, 11), day(2027, 1, 15)))

	sent.AssertBroadcasted(func(_ projects.Changed, b broadcasttest.Broadcast) bool {
		return len(b.Payload()) == 0 && slices.Equal(b.Channels, []broadcast.Channel{
			broadcast.Private(workspaces.SetupChannel(s.workspace.ID)),
			broadcast.Private(workspaces.MemberChannel(s.workspace.ID, s.renato.ID)),
		})
	})
}

func TestAThousandProjectsAreReadAsTen(t *testing.T) {
	queries := new(atomic.Int64)
	s := openStudio(t, laraveltest.OptionFunc(func(_ testing.TB, options *laravel.Options) {
		options.QueryListener = func(context.Context, db.ExecutedQuery) { queries.Add(1) }
	}))
	s.fill(t, 10)
	signedIn := s.client.ActingAs(&s.ana)
	read := func() (int64, time.Duration) {
		before, start := queries.Load(), time.Now()
		signedIn.Get("/projects").AssertOK()

		return queries.Load() - before, time.Since(start)
	}
	read()
	ten, _ := read()

	s.fill(t, 990)
	if _, err := db.Exec(s.client.Context(), "analyze"); err != nil {
		t.Fatal(err)
	}
	thousand, took := read()
	t.Logf("%d queries, %s", thousand, took)
	if thousand != ten {
		t.Errorf("%d queries with 1000 projects, %d with 10", thousand, ten)
	}
	signedIn.Get("/projects").AssertPropCount("projects.data", portfolio.PageSize).AssertProp("counts.all", 1000)
	for _, query := range []string{"?search=renato", "?search=projeto+9", "?search=nada", "?view=yours"} {
		start := time.Now()
		signedIn.Get("/projects" + query).AssertOK()
		t.Logf("%s: %s", query, time.Since(start))
	}

	seen := map[string]bool{}
	rows := s.list(t, s.desk(t, s.ana, models.RoleOwner, search("")), portfolio.PageSize)
	for _, row := range rows {
		seen[row.Key] = true
	}
	if len(rows) != 1000 || len(seen) != 1000 {
		t.Errorf("read %d rows, %d of them different", len(rows), len(seen))
	}
}

// fill adds projects with eight tasks and three milestones each, in the database.
func (s *studio) fill(t *testing.T, amount int) {
	t.Helper()
	for _, step := range []string{
		`insert into meetings (workspace_id, user_id, creation_key, goal, status, round, question_limit, state, created_at, updated_at)
			select ?, ?, gen_random_uuid(), 'x', 'approved', 1, 9, '{}', now(), now() from generate_series(1, ?)`,
		`insert into projects (workspace_id, meeting_id, name, goal, starts_on, ends_on)
			select m.workspace_id, m.id, 'Projeto ' || m.id, 'x', '2026-12-01', date '2026-12-20' + (m.id % 300)::int from meetings m
			where m.workspace_id = ? and not exists (select 1 from projects p where p.meeting_id = m.id)`,
		`insert into project_columns (workspace_id, project_id, place, name)
			select p.workspace_id, p.id, c.place, c.place from projects p cross join (values ('todo'), ('doing'), ('done')) c(place)
			where p.workspace_id = ? on conflict do nothing`,
		`insert into tasks (workspace_id, project_id, column_id, member_id, title, starts_on, ends_on, position)
			select p.workspace_id, p.id, c.id, (array[?, ?, ?, null]::bigint[])[1 + (p.id + n) % 4], 'Tarefa ' || n,
				date '2026-12-25' + (n * 4 + p.id % 9)::int, date '2026-12-29' + (n * 4 + p.id % 9)::int, n
			from projects p join project_columns c on c.project_id = p.id and c.place = 'todo' cross join generate_series(1, 8) n
			where p.workspace_id = ? and not exists (select 1 from tasks t where t.project_id = p.id)`,
		`insert into project_milestones (workspace_id, project_id, name, reached_on)
			select p.workspace_id, p.id, 'Marco ' || n, date '2027-01-10' + n * 9 from projects p cross join generate_series(1, 3) n
			where p.workspace_id = ? and not exists (select 1 from project_milestones m where m.project_id = p.id)`,
	} {
		values := []any{s.workspace.ID}
		switch {
		case strings.Contains(step, "gen_random_uuid"):
			values = append(values, s.ana.ID, amount)
		case strings.Contains(step, "array["):
			values = []any{s.anaID, s.biaID, s.rafa, s.workspace.ID}
		}
		if _, err := db.Exec(s.client.Context(), step, values...); err != nil {
			t.Fatal(err)
		}
	}
}

func TestTheSizeOfTheWorkspaceIsCountedForWhoSeesIt(t *testing.T) {
	s := openStudio(t)
	have := 0
	for _, amount := range []int{0, 1, 5, 6, 21} {
		for ; have < amount; have++ {
			s.project(t, fmt.Sprintf("Projeto %d", have), day(2027, 2, 1+have))
		}
		page := s.client.ActingAs(&s.ana).Get("/projects").AssertOK()
		page.AssertProp("counts.total", amount).AssertPropCount("projects.data", min(amount, portfolio.PageSize))
	}
	// A page that is read again brings everything it had.
	s.client.ActingAs(&s.ana).Get("/projects?loaded=40").AssertPropCount("projects.data", 21)
}
