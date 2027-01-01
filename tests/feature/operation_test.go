package feature_test

import (
	"slices"
	"strconv"
	"testing"

	"go.laravel.com/broadcast"
	"go.laravel.com/broadcasttest"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

const administrator = "Administrador"

// teamRole is what the settings send of someone in the team.
func teamRole(role, position string) map[string]any {
	return map[string]any{"role": role, "position": position, "responsibilities": "Answers the clients."}
}

// assignable returns the addresses of who can be given work, in order.
func assignable(t *testing.T, client *laraveltest.Client, workspaceID int64) []string {
	t.Helper()

	people, err := workspaces.Assignable(client.Context(), workspaceID)
	if err != nil {
		t.Fatal(err)
	}
	emails := make([]string, len(people))
	for i, person := range people {
		emails[i] = person.Email
	}

	return emails
}

func expectAssignable(t *testing.T, client *laraveltest.Client, workspaceID int64, want ...models.User) {
	t.Helper()

	emails := make([]string, len(want))
	for i, user := range want {
		emails[i] = user.Email
	}
	if got := assignable(t, client, workspaceID); !slices.Equal(got, emails) {
		t.Errorf("who can be given work = %v, want %v", got, emails)
	}
}

func TestTheOwnerSaysWhatTheyDoInTheOnboardingAndChangesItLater(t *testing.T) {
	setup := found(t, tests.New(t))
	client := setup.client

	client.AssertDatabaseHas("workspace_members", db.Values{
		"workspace_id": setup.id, "user_id": setup.owner.ID, "role": "owner", "position": nil,
		"responsibilities": "Closes the deals.", "participates_in_operation": true,
	})
	client.Get("/settings/account").AssertInertia("Settings/Account").
		AssertProp("workspace.position", administrator).AssertProp("operation.position", administrator).
		AssertProp("operation.responsibilities", "Closes the deals.").AssertProp("operation.participates", true).
		AssertProp("maestroName", "Tom")

	client.PutJSON("/settings/operation", map[string]any{
		"responsibilities": "Approves the art.", "participates_in_operation": false,
	}).AssertNoContent()
	client.Get("/settings/account").AssertProp("operation.responsibilities", "Approves the art.").
		AssertProp("operation.participates", false)
	client.AssertDatabaseHas("audit_events", db.Values{
		"action": "member.updated", "workspace_id": setup.id,
		"actor_user_id": setup.owner.ID, "subject_user_id": setup.owner.ID,
	})
}

func TestAWorkspaceOfOnePersonGivesThemTheWork(t *testing.T) {
	client := tests.New(t)
	setup := found(t, client, map[string]any{"invitations": []any{}})

	people, err := workspaces.Assignable(client.Context(), setup.id)
	if err != nil {
		t.Fatal(err)
	}
	if len(people) != 1 || people[0].Email != setup.owner.Email || people[0].Position != administrator ||
		people[0].Responsibilities != "Closes the deals." {
		t.Errorf("who can be given work = %+v, want the owner alone", people)
	}
}

func TestWhoRunsTheWorkspaceLeavesTheOperationAndComesBack(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	admin, _ := member(t, client, models.RoleAdmin, workspace)
	operator, _ := member(t, client, models.RoleOperator, workspace)
	// Someone else's team never mixes in.
	outsider, elsewhere := member(t, client, models.RoleOwner)
	member(t, client, models.RoleOperator, elsewhere)
	takePart := func(user models.User, participates bool) {
		t.Helper()
		client.NewBrowser().ActingAs(&user).PutJSON("/settings/operation", map[string]any{
			"responsibilities": "", "participates_in_operation": participates,
		}).AssertNoContent()
	}

	expectAssignable(t, client, workspace.ID, owner, admin, operator)
	takePart(owner, false)
	expectAssignable(t, client, workspace.ID, admin, operator)
	takePart(admin, false)
	takePart(outsider, false)
	expectAssignable(t, client, workspace.ID, operator)
	takePart(owner, true)
	expectAssignable(t, client, workspace.ID, owner, operator)

	// Out of the operation or in it, problems go to who runs the workspace.
	people, err := workspaces.Administrators(client.Context(), workspace.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(people) != 2 || people[0].Email != owner.Email || people[1].Email != admin.Email {
		t.Errorf("administrators = %+v, want the owner and the administrator", people)
	}
}

func TestAnOperatorSaysWhatTheyDoButIsAlwaysInTheOperation(t *testing.T) {
	client := tests.New(t)
	operator, workspace := member(t, client, models.RoleOperator)
	signedIn := client.ActingAs(&operator)

	signedIn.PutJSON("/settings/operation", map[string]any{"position": "", "responsibilities": ""}).
		AssertInvalid("position")
	signedIn.PutJSON("/settings/operation", map[string]any{
		"position": "Editor", "responsibilities": "", "participates_in_operation": false,
	}).AssertInvalid("participates_in_operation")

	signedIn.PutJSON("/settings/operation", map[string]any{"position": "Editor", "responsibilities": "Cuts video."}).
		AssertNoContent()
	signedIn.Get("/settings/account").AssertProp("workspace.position", "Editor").
		AssertProp("operation.responsibilities", "Cuts video.").AssertProp("operation.participates", true)
	expectAssignable(t, client, workspace.ID, operator)
	client.NewBrowser().PutJSON("/settings/operation", map[string]any{"position": "Editor"}).AssertUnauthorized()
}

func TestNobodyWritesThePositionOfAnAdministrator(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	admin, _ := member(t, client, models.RoleAdmin, workspace)
	// Whatever the column holds, the role says what they are.
	_, err := model.Query[models.WorkspaceMember]().Where("workspace_id", "=", workspace.ID).
		Update(client.Context(), db.Values{"position": "Stagiaire"})
	if err != nil {
		t.Fatal(err)
	}
	signedIn := client.NewBrowser().ActingAs(&owner)

	signedIn.Get("/settings/team").AssertProp("team.members.0.position", administrator).
		AssertProp("team.members.1.position", administrator).AssertDontSee("Stagiaire")
	signedIn.Get("/").AssertProp("workspace.position", administrator)
	for _, user := range []models.User{owner, admin} {
		client.NewBrowser().ActingAs(&user).PutJSON("/settings/operation", map[string]any{
			"position": "CEO", "responsibilities": "", "participates_in_operation": true,
		}).AssertInvalid("position")
	}
	signedIn.PutJSON(place(t, client, workspace, admin), teamRole("admin", "CEO")).AssertInvalid("position")
	signedIn.PostJSON("/settings/team/invitations", map[string]any{
		"email": "new@example.com", "name": "Nova", "role": "admin", "position": "CEO",
	}).AssertInvalid("position")
}

func TestAnInvitedAdministratorRunsTheWorkspaceWithoutOwningIt(t *testing.T) {
	client := tests.New(t)
	setup := found(t, client, map[string]any{"invitations": []any{map[string]any{
		"email": "bia@example.com", "name": "Bia Souza", "role": "admin", "position": "", "responsibilities": "Sales.",
	}}})
	bia := client.NewBrowser()
	bia.PostJSON("/invitation-acceptances", map[string]any{
		"token": token(t, setup.emails, "bia@example.com"),
		"name":  "Bia", "password": secret, "password_confirmation": secret,
	}).AssertNoContent()
	client.AssertDatabaseHas("workspace_members", db.Values{
		"workspace_id": setup.id, "role": "admin", "position": nil,
		"responsibilities": "Sales.", "participates_in_operation": true,
	})

	bia.Get("/").AssertProp("workspace.role", "admin").AssertProp("workspace.position", administrator)
	bia.WithoutRedirects().Get("/settings").AssertRedirectToRoute("settings.workspace")
	bia.Get("/projects").AssertProp("maestroName", "Tom")
	for _, target := range []string{
		"/settings/workspace", "/settings/maestro", "/settings/autonomy", "/settings/kanban", "/settings/team",
	} {
		bia.Get(target).AssertOK().AssertProp("summary.people", 2)
	}
	bia.PutJSON("/settings/autonomy", map[string]any{"autonomy": "low"}).AssertNoContent()
	bia.PutJSON("/settings/workspace", map[string]any{"workspace_name": "Acme 2", "color": "#112233"}).AssertNoContent()
	bia.PutJSON("/settings/team/visibility", map[string]any{"visibility": "own"}).AssertNoContent()
	bia.PostJSON("/settings/team/invitations", person("caio@example.com")).AssertStatus(201)
	// The owner is in the team already, and so are they.
	bia.PostJSON("/settings/team/invitations", person(setup.owner.Email)).AssertInvalid("email")
	bia.PostJSON("/settings/team/invitations", person("bia@example.com")).AssertInvalid("email")

	// The owner is out of reach, and the workspace is not theirs to have made.
	workspace := models.Workspace{ID: setup.id}
	owner := place(t, client, workspace, setup.owner)
	bia.DeleteJSON(owner).AssertNotFound()
	bia.PutJSON(owner, teamRole("operator", "Designer")).AssertNotFound()
	bia.GetJSON("/onboarding/ready").AssertForbidden()
	bia.DeleteJSON("/settings/workspace").AssertStatus(405)
	client.AssertDatabaseHas("workspace_members", db.Values{"user_id": setup.owner.ID, "role": "owner"})
}

func TestOnlyTheOwnerMakesAndUnmakesAdministrators(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	owner, workspace := member(t, client, models.RoleOwner)
	admin, _ := member(t, client, models.RoleAdmin, workspace)
	other, _ := member(t, client, models.RoleAdmin, workspace)
	bia, _ := member(t, client, models.RoleOperator, workspace)
	hers := place(t, client, workspace, bia)
	theirs := place(t, client, workspace, other)
	asOwner := client.NewBrowser().ActingAs(&owner)
	asAdmin := client.NewBrowser().ActingAs(&admin)
	asOperator := client.NewBrowser().ActingAs(&bia)

	// An administrator changes what an operator does, and nobody's role.
	asAdmin.PutJSON(hers, teamRole("operator", "Editor")).AssertNoContent()
	asAdmin.PutJSON(hers, teamRole("admin", "")).AssertForbidden()
	asAdmin.PutJSON(theirs, teamRole("operator", "Editor")).AssertNotFound()
	asAdmin.DeleteJSON(theirs).AssertNotFound()
	asAdmin.PutJSON(place(t, client, workspace, admin), teamRole("operator", "Editor")).AssertNotFound()
	asAdmin.PostJSON("/settings/team/invitations", map[string]any{
		"email": "new@example.com", "name": "Nova", "role": "admin", "position": "",
	}).AssertForbidden()
	asOperator.PutJSON(hers, teamRole("admin", "")).AssertForbidden()
	asOwner.PutJSON(hers, teamRole("owner", "")).AssertInvalid("role")
	client.AssertDatabaseHas("workspace_members", db.Values{"user_id": bia.ID, "role": "operator", "position": "Editor"})

	asOwner.PutJSON(hers, teamRole("admin", "")).AssertNoContent()
	asOperator.Get("/settings/team").AssertOK().AssertProp("workspace.role", "admin")
	asOperator.PutJSON("/settings/operation", map[string]any{
		"responsibilities": "", "participates_in_operation": false,
	}).AssertNoContent()
	expectAssignable(t, client, workspace.ID, owner, admin, other)

	// Back in the team, they work in it again, and need a position.
	asOwner.PutJSON(hers, teamRole("operator", "")).AssertInvalid("position")
	asOwner.PutJSON(hers, teamRole("operator", "Designer")).AssertNoContent()
	asOperator.GetJSON("/settings/team").AssertForbidden()
	expectAssignable(t, client, workspace.ID, owner, admin, other, bia)
	asOwner.DeleteJSON(theirs).AssertNoContent()

	for _, action := range []string{"member.promoted", "member.demoted"} {
		client.AssertDatabaseHas("audit_events", db.Values{
			"action": action, "workspace_id": workspace.ID, "actor_user_id": owner.ID, "subject_user_id": bia.ID,
		})
	}
	broadcasts.AssertBroadcasted(func(_ workspaces.MembershipChanged, b broadcasttest.Broadcast) bool {
		return b.Channels[0] == broadcast.Private(workspaces.MemberChannel(workspace.ID, bia.ID)) &&
			len(b.Payload()) == 1 && b.Payload()["workspace_id"] == float64(workspace.ID)
	})
}

func TestAnInvitationOfAnAdministratorIsTheOwnersAlone(t *testing.T) {
	client := tests.New(t)
	setup := found(t, client)
	invitation, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", setup.id).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	pending := "/settings/team/invitations/" + strconv.FormatInt(invitation.ID, 10)
	admin, _ := member(t, client, models.RoleAdmin, models.Workspace{ID: setup.id})
	asOwner := client.NewBrowser().ActingAs(&setup.owner)
	asAdmin := client.NewBrowser().ActingAs(&admin)
	change := func(role, position string) map[string]any {
		return map[string]any{"name": "Bia", "role": role, "position": position}
	}

	asAdmin.PutJSON(pending, change("operator", "Lead")).AssertNoContent()
	asAdmin.PutJSON(pending, change("admin", "")).AssertForbidden()
	asOwner.PutJSON(pending, change("admin", "")).AssertNoContent()
	client.AssertDatabaseHas("audit_events", db.Values{"action": "invitation.updated", "workspace_id": setup.id})
	asOwner.Get("/settings/team").AssertProp("team.invitations.0.role", "admin").
		AssertProp("team.invitations.0.position", administrator)

	asAdmin.PutJSON(pending, change("operator", "Lead")).AssertNotFound()
	asAdmin.DeleteJSON(pending).AssertNotFound()
	asOwner.DeleteJSON(pending).AssertNoContent()
}

func TestAnAdministratorHearsOfTheTeamAndOfAnotherWorkspaceNothing(t *testing.T) {
	client := tests.New(t, withReverb)
	admin, mine := member(t, client, models.RoleAdmin)
	other := client.Create(factories.Workspace)
	signedIn := client.NewBrowser().ActingAs(&admin)

	subscribe(signedIn, workspaces.SetupChannel(mine.ID)).AssertOK()
	subscribe(signedIn, workspaces.SetupChannel(other.ID)).AssertForbidden()
}
