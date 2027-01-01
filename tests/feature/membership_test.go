package feature_test

import (
	"strconv"
	"testing"

	"go.laravel.com/broadcast"
	"go.laravel.com/broadcasttest"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

func enter(client *laraveltest.Client, workspaceID int64) *webtest.Response {
	return client.PutJSON("/current-workspace", map[string]any{"workspace_id": workspaceID})
}

// memberID returns the id of the user's place in the workspace.
func memberID(t *testing.T, client *laraveltest.Client, workspace models.Workspace, user models.User) int64 {
	t.Helper()

	member, err := model.Query[models.WorkspaceMember]().
		Where("workspace_id", "=", workspace.ID).Where("user_id", "=", user.ID).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return member.ID
}

// place returns the address of a member in the settings of the team.
func place(t *testing.T, client *laraveltest.Client, workspace models.Workspace, user models.User) string {
	t.Helper()

	return "/settings/team/members/" + strconv.FormatInt(memberID(t, client, workspace, user), 10)
}

// withReverb signs channel subscriptions, which no other connection does.
var withReverb = laraveltest.Env(map[string]string{
	"BROADCAST_CONNECTION": "reverb",
	"REVERB_APP_ID":        "test", "REVERB_APP_KEY": "test-key", "REVERB_APP_SECRET": "test-secret",
})

func subscribe(client *laraveltest.Client, channel string) *webtest.Response {
	return client.PostJSON("/broadcasting/auth", map[string]any{
		"socket_id": "1.1", "channel_name": "private-" + channel,
	})
}

func TestAGuestOfSeveralWorkspacesMovesBetweenThem(t *testing.T) {
	client := tests.New(t, withOperationalRoutes)
	guest, first := member(t, client, models.RoleOperator)
	second := client.Create(factories.Workspace)
	join(t, client, guest, models.RoleOperator, second)
	own := client.Create(factories.Workspace)
	join(t, client, guest, models.RoleOwner, own)
	signedIn := client.ActingAs(&guest)

	signedIn.Get("/").AssertProp("workspace.id", first.ID).AssertPropCount("workspaces", 3).
		AssertProp("workspaces.1.name", second.Name).AssertProp("workspaces.2.role", "owner")

	enter(signedIn, second.ID).AssertNoContent()
	signedIn.GetJSON("/test/member").AssertJSONPath("workspace_id", second.ID)
	signedIn.GetJSON("/test/owner").AssertForbidden()

	// The role is that of the workspace entered.
	enter(signedIn, own.ID).AssertNoContent()
	signedIn.GetJSON("/test/owner").AssertOK().AssertJSONPath("workspace_id", own.ID)
	// The browser forgets the pages of the workspace left behind.
	page(signedIn, "/").AssertProp("workspace.role", "owner").AssertJSONPath("clearHistory", true)
}

func TestNobodyEntersAWorkspaceTheyAreNotIn(t *testing.T) {
	client := tests.New(t)
	ana, own := member(t, client, models.RoleOwner)
	_, other := member(t, client, models.RoleOwner)
	signedIn := client.ActingAs(&ana)

	// The same answer whether or not it exists.
	enter(signedIn, other.ID).AssertNotFound()
	enter(signedIn, other.ID+1_000_000).AssertNotFound()
	signedIn.PutJSON("/current-workspace", map[string]any{}).AssertInvalid("workspace_id")
	signedIn.Get("/").AssertProp("workspace.id", own.ID)

	enter(client.NewBrowser(), own.ID).AssertUnauthorized()
}

func TestAChangeFromAPageOfAnotherWorkspaceIsRefused(t *testing.T) {
	client := tests.New(t)
	ana, first := member(t, client, models.RoleOwner)
	second := client.Create(factories.Workspace)
	join(t, client, ana, models.RoleOwner, second)
	signedIn := client.ActingAs(&ana)
	change := map[string]any{"visibility": "all"}
	stale := signedIn.WithHeader(workspaces.PageHeader, strconv.FormatInt(first.ID, 10))

	// Another tab of the same session moved on.
	enter(signedIn, second.ID).AssertNoContent()
	stale.PutJSON("/settings/team/visibility", change).AssertStatus(409).AssertJSONPath("code", "workspace_changed")
	client.AssertDatabaseHas("workspaces", db.Values{"id": second.ID, "task_visibility": "own"})

	signedIn.WithHeader(workspaces.PageHeader, strconv.FormatInt(second.ID, 10)).
		PutJSON("/settings/team/visibility", change).AssertNoContent()
	client.AssertDatabaseHas("workspaces", db.Values{"id": second.ID, "task_visibility": "all"})
	client.AssertDatabaseHas("workspaces", db.Values{"id": first.ID, "task_visibility": "own"})
}

func TestAnOwnerJoinsAnotherWorkspaceByInvitation(t *testing.T) {
	client := tests.New(t)
	busy, own := member(t, client, models.RoleOwner)
	setup := found(t, client, map[string]any{"invitations": []any{person(busy.Email)}})
	link := token(t, setup.emails, busy.Email)
	signedIn := client.NewBrowser().ActingAs(&busy)

	signedIn.Get("/invitations/"+link).AssertProp("offer.state", "accept")
	signedIn.PostJSON("/invitation-acceptances", map[string]any{"token": link}).AssertNoContent()

	// Straight into the workspace that invited them.
	signedIn.Get("/").AssertProp("workspace.id", setup.id).AssertProp("workspace.role", "operator").
		AssertPropCount("workspaces", 2)
	enter(signedIn, own.ID).AssertNoContent()
	signedIn.Get("/").AssertProp("workspace.id", own.ID).AssertProp("workspace.role", "owner")
}

func TestAnOwnerRemovesSomeoneFromTheTeam(t *testing.T) {
	client := tests.New(t, withOperationalRoutes)
	broadcasts := broadcasttest.New(client)
	owner, workspace := member(t, client, models.RoleOwner)
	bia, _ := member(t, client, models.RoleOperator, workspace)
	elsewhere := client.Create(factories.Workspace)
	join(t, client, bia, models.RoleOperator, elsewhere)
	theirs := client.NewBrowser().ActingAs(&bia)
	theirs.GetJSON("/test/member").AssertJSONPath("workspace_id", workspace.ID)
	target := place(t, client, workspace, bia)

	client.NewBrowser().ActingAs(&owner).DeleteJSON(target).AssertNoContent()

	// Out at once, with the account and the other workspace as they were.
	theirs.GetJSON("/test/member").AssertJSONPath("workspace_id", elsewhere.ID)
	enter(theirs, workspace.ID).AssertNotFound()
	client.AssertDatabaseMissing("workspace_members", db.Values{"workspace_id": workspace.ID, "user_id": bia.ID})
	client.AssertDatabaseHas("workspace_members", db.Values{"workspace_id": elsewhere.ID, "user_id": bia.ID})
	client.AssertDatabaseHas("users", db.Values{"id": bia.ID, "email": bia.Email})
	client.AssertDatabaseHas("audit_events", db.Values{
		"action": "member.removed", "result": "success", "workspace_id": workspace.ID,
		"actor_user_id": owner.ID, "subject_user_id": bia.ID,
	})

	broadcasts.AssertBroadcasted(func(_ workspaces.MembershipEnded, b broadcasttest.Broadcast) bool {
		return b.Channels[0] == broadcast.Private(workspaces.MemberChannel(workspace.ID, bia.ID)) &&
			len(b.Payload()) == 1 && b.Payload()["workspace_id"] == float64(workspace.ID)
	})
	broadcasts.AssertBroadcasted[workspaces.SetupChanged]()

	// Removing twice finds nobody, and records nothing more.
	client.NewBrowser().ActingAs(&owner).DeleteJSON(target).AssertNotFound()
	removals, err := model.Query[models.AuditEvent]().Where("action", "=", "member.removed").Count(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if removals != 1 {
		t.Errorf("records of the removal = %d, want 1", removals)
	}
}

func TestSomeoneRemovedFromTheirOnlyWorkspaceStartsOver(t *testing.T) {
	client := tests.New(t)
	setup := found(t, client)
	link := token(t, setup.emails, "bia@example.com")
	bia := client.NewBrowser()
	bia.PostJSON("/invitation-acceptances", map[string]any{
		"token": link, "name": "Bia", "password": secret, "password_confirmation": secret,
	}).AssertNoContent()
	account, err := model.Query[models.User]().Where("email", "=", "bia@example.com").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	owner := client.NewBrowser().ActingAs(&setup.owner)

	owner.DeleteJSON(place(t, client, models.Workspace{ID: setup.id}, account)).AssertNoContent()

	bia.WithoutRedirects().Get("/").AssertRedirectToRoute("onboarding")
	bia.PutJSON("/settings/account", map[string]any{"name": "Bia"}).AssertForbidden()

	// Inviting them again is how they come back.
	owner.PostJSON("/settings/team/invitations", person("bia@example.com")).AssertStatus(201)
	again := token(t, setup.emails, "bia@example.com")
	bia.PostJSON("/invitation-acceptances", map[string]any{"token": again}).AssertNoContent()
	bia.Get("/").AssertProp("workspace.id", setup.id)
}

func TestOnlyTheOwnerRemovesAndOnlyFromTheirTeam(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	bia, _ := member(t, client, models.RoleOperator, workspace)
	caio, _ := member(t, client, models.RoleOperator, workspace)
	outsider, _ := member(t, client, models.RoleOwner)
	target := place(t, client, workspace, bia)

	client.NewBrowser().DeleteJSON(target).AssertUnauthorized()
	client.NewBrowser().ActingAs(&caio).DeleteJSON(target).AssertForbidden()
	client.NewBrowser().ActingAs(&bia).DeleteJSON(target).AssertForbidden()
	client.NewBrowser().ActingAs(&outsider).DeleteJSON(target).AssertNotFound()
	signedIn := client.NewBrowser().ActingAs(&owner)
	// Nor themselves: a workspace keeps its owner.
	signedIn.DeleteJSON(place(t, client, workspace, owner)).AssertNotFound()
	signedIn.DeleteJSON("/settings/team/members/bia").AssertNotFound()

	client.AssertDatabaseCount("workspace_members", 4)
	client.AssertDatabaseMissing("audit_events", db.Values{"action": "member.removed"})
}

func TestARemovedPersonLosesTheChannelsOfTheWorkspace(t *testing.T) {
	client := tests.New(t, withReverb)
	owner, workspace := member(t, client, models.RoleOwner)
	bia, _ := member(t, client, models.RoleOperator, workspace)
	channel := workspaces.MemberChannel(workspace.ID, bia.ID)
	theirs := client.NewBrowser().ActingAs(&bia)

	subscribe(theirs, channel).AssertOK()
	// Each person's channel is theirs alone, the owner included.
	subscribe(theirs, workspaces.MemberChannel(workspace.ID, owner.ID)).AssertForbidden()
	subscribe(client.NewBrowser().ActingAs(&owner), channel).AssertForbidden()
	subscribe(client.NewBrowser(), channel).AssertForbidden()

	client.NewBrowser().ActingAs(&owner).DeleteJSON(place(t, client, workspace, bia)).AssertNoContent()
	subscribe(theirs, channel).AssertForbidden()
}

func TestAChannelFollowsTheWorkspaceInUse(t *testing.T) {
	client := tests.New(t, withReverb)
	ana, first := member(t, client, models.RoleOwner)
	second := client.Create(factories.Workspace)
	join(t, client, ana, models.RoleOwner, second)
	signedIn := client.ActingAs(&ana)

	subscribe(signedIn, workspaces.SetupChannel(first.ID)).AssertOK()
	enter(signedIn, second.ID).AssertNoContent()
	subscribe(signedIn, workspaces.SetupChannel(first.ID)).AssertForbidden()
	subscribe(signedIn, workspaces.SetupChannel(second.ID)).AssertOK()
}

func TestThePageSaysWhatThePersonDoesInTheWorkspaceInUse(t *testing.T) {
	client := tests.New(t)
	owner, studio := member(t, client, models.RoleOwner)
	operator, _ := member(t, client, models.RoleOperator, studio)
	_, err := model.Query[models.WorkspaceMember]().
		Where("workspace_id", "=", studio.ID).Where("user_id", "=", operator.ID).
		Update(client.Context(), db.Values{"position": "Designer"})
	if err != nil {
		t.Fatal(err)
	}

	page(client.NewBrowser().ActingAs(&operator), "/settings/account").AssertProp("workspace.position", "Designer")
	page(client.NewBrowser().ActingAs(&owner), "/settings/account").AssertProp("workspace.position", administrator)
}
