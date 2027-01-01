package feature_test

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/png"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/mailtest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/maestros"
	"app/models"
	"app/tests"
	"app/workspaces"
)

func person(email string) map[string]any {
	return map[string]any{
		"email": email, "name": "Bia Souza", "role": "operator", "position": "Designer", "responsibilities": "",
	}
}

// answers is what the wizard sends, with changes applied.
func answers(changes ...map[string]any) map[string]any {
	all := map[string]any{
		"creation_key":   "5e0f6a3c-6f0e-4c43-9d53-0d6f3a5f1a01",
		"workspace_name": "Acme", "color": "#17b765", "about": "We make things.",
		"maestro_name": "Tom", "shape": "ball", "eye_color": "#17b765", "tone": "light",
		"eyes": nil, "drawing": nil, "skin_color": nil,
		"responsibilities": "Closes the deals.", "participates_in_operation": true,
		"autonomy": "high", "visibility": "all", "invitations": []any{person("bia@example.com")},
	}
	for _, change := range changes {
		for field, value := range change {
			all[field] = value
		}
	}

	return all
}

// drawing is the data URL of a blank PNG of the given side.
func drawing(t *testing.T, side int) string {
	t.Helper()

	var encoded bytes.Buffer
	if err := png.Encode(&encoded, image.NewRGBA(image.Rect(0, 0, side, side))); err != nil {
		t.Fatal(err)
	}

	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(encoded.Bytes())
}

// founded is a workspace made through the onboarding, with one person invited.
type founded struct {
	client *laraveltest.Client
	emails *mailtest.Fake
	owner  models.User
	id     int64
}

func found(t *testing.T, client *laraveltest.Client, changes ...map[string]any) founded {
	t.Helper()

	emails := mailtest.New(client)
	owner := account(t, client)
	signedIn := client.ActingAs(&owner)
	signedIn.PostJSON("/onboarding", answers(changes...)).AssertNoContent()
	member, err := model.Query[models.WorkspaceMember]().
		Where("user_id", "=", owner.ID).Where("role", "=", models.RoleOwner).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	// The client it returns stays signed in as the owner.
	return founded{client: signedIn, emails: emails, owner: owner, id: member.WorkspaceID}
}

const anotherKey = "5e0f6a3c-6f0e-4c43-9d53-0d6f3a5f1a02"

var invitationLink = regexp.MustCompile(`/invitations/([A-Za-z0-9_-]+)`)

// token returns the one in the last email sent to address.
func token(t *testing.T, emails *mailtest.Fake, address string) string {
	t.Helper()

	sent := emails.Emails()
	for i := len(sent) - 1; i >= 0; i-- {
		for _, to := range sent[i].To {
			if to.Email != address {
				continue
			}
			if match := invitationLink.FindStringSubmatch(sent[i].HTML); match != nil {
				return match[1]
			}
		}
	}
	t.Fatalf("no invitation was sent to %s", address)

	return ""
}

func TestTheOnboardingSavesEveryAnswerAtOnce(t *testing.T) {
	setup := found(t, tests.New(t))
	ctx := setup.client.Context()

	workspace, err := model.Find[models.Workspace](ctx, setup.id)
	if err != nil {
		t.Fatal(err)
	}
	if workspace.Name != "Acme" || workspace.AccentColor != "#17b765" || workspace.TaskVisibility != models.VisibilityAll {
		t.Errorf("workspace = %+v", workspace)
	}
	setup.client.AssertDatabaseHas("maestros", db.Values{"workspace_id": setup.id, "name": "Tom", "autonomy": "high"})
	setup.client.AssertDatabaseHas("workspace_invitations", db.Values{
		"workspace_id": setup.id, "email": "bia@example.com", "position": "Designer", "role": "operator",
	})
	if len(setup.emails.Emails()) != 1 {
		t.Fatalf("emails = %d, want the invitation alone", len(setup.emails.Emails()))
	}

	res := setup.client.Get("/onboarding/ready").AssertOK().AssertInertia("OnboardingReady")
	res.AssertProp("maestro.name", "Tom").AssertProp("setup.drawing", "none")
	res.AssertProp("setup.invitations.total", 1).AssertProp("setup.invitations.sent", 1)
}

func TestARepeatedOnboardingSucceedsAndSavesNothingNew(t *testing.T) {
	setup := found(t, tests.New(t))

	setup.client.PostJSON("/onboarding", answers(map[string]any{
		"workspace_name": "Another", "invitations": []any{person("caio@example.com")},
	})).AssertNoContent()

	setup.client.AssertDatabaseCount("workspaces", 1)
	setup.client.AssertDatabaseCount("workspace_invitations", 1)
}

func TestARefusedAnswerSavesNothing(t *testing.T) {
	client := tests.New(t)
	mailtest.New(client)
	owner := account(t, client)
	signedIn := client.ActingAs(&owner)

	for field, change := range map[string]map[string]any{
		"invitations.0.email": {"invitations": []any{person(owner.Email)}},
		"invitations.1.email": {"invitations": []any{person("bia@example.com"), person("BIA@example.com")}},
		"invitations":         {"invitations": crowd(16)},
		"workspace_name":      {"workspace_name": "a"},
		"color":               {"color": "green"},
		"autonomy":            {"autonomy": "total"},
		"visibility":          {"visibility": "nobody"},
		"maestro_name":        {"maestro_name": ""},
		"drawing":             {"shape": "own", "skin_color": "#ffffff"},
		"invitations.0.position": {"invitations": []any{map[string]any{
			"email": "bia@example.com", "name": "Bia", "role": "operator", "position": "", "responsibilities": "",
		}}},
	} {
		client.NewBrowser().ActingAs(&owner).PostJSON("/onboarding", answers(change)).AssertInvalid(field)
	}
	// The route allows ten answers a minute.
	client.Freeze().Travel(2 * time.Minute)
	// Not a PNG, whatever it says, and one too large in pixels.
	for _, bad := range []string{
		"data:image/png;base64," + base64.StdEncoding.EncodeToString([]byte("<svg/>")),
		drawing(t, maestros.MaxDrawingSide+1),
	} {
		signedIn.PostJSON("/onboarding", answers(map[string]any{
			"shape": "own", "skin_color": "#ffffff", "drawing": bad,
		})).AssertInvalid("drawing")
	}

	client.AssertDatabaseEmpty("workspaces")
	client.AssertDatabaseEmpty("maestros")
	client.AssertDatabaseEmpty("workspace_invitations")
}

func crowd(size int) []any {
	people := make([]any, size)
	for i := range people {
		people[i] = person("person" + strconv.Itoa(i) + "@example.com")
	}

	return people
}

func TestAnotherOnboardingOfAnOwnerIsRefusedAtTheLimit(t *testing.T) {
	client := tests.New(t)
	setup := found(t, client)
	for range workspaces.MaxOwned - 1 {
		join(t, client, setup.owner, models.RoleOwner, client.Create(factories.Workspace))
	}

	setup.client.PostJSON("/onboarding", answers(map[string]any{"creation_key": anotherKey, "invitations": []any{}})).
		AssertInvalid("workspace_name")
	setup.client.PostJSON("/onboarding", answers(map[string]any{"creation_key": "not-a-key"})).
		AssertInvalid("creation_key")

	setup.client.AssertDatabaseCount("workspaces", workspaces.MaxOwned)
}

func TestAnotherPersonsKeyFindsNothing(t *testing.T) {
	client := tests.New(t)
	found(t, client)
	other := account(t, client)

	client.NewBrowser().ActingAs(&other).PostJSON("/onboarding", answers(map[string]any{"invitations": []any{}})).
		AssertNoContent()

	client.AssertDatabaseCount("workspaces", 2)
}

func TestAnOwnDrawingIsStoredAndShownToTheWorkspaceAlone(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	setup := found(t, client, map[string]any{
		"shape": "own", "skin_color": "#AABBCC", "drawing": drawing(t, 16),
		"eyes": map[string]any{"x": 1, "y": 2, "scale": 1, "spread": 0},
	})

	maestro, err := maestros.Find(client.Context(), setup.id)
	if err != nil {
		t.Fatal(err)
	}
	if maestro.DrawingPath == nil || maestro.StagedDrawingPath != nil {
		t.Fatalf("maestro = %+v, want a stored drawing", maestro)
	}
	if !strings.HasPrefix(*maestro.DrawingPath, "workspaces/"+strconv.FormatInt(setup.id, 10)+"/drawings/") {
		t.Errorf("path = %q, want the workspace's own directory", *maestro.DrawingPath)
	}
	res := setup.client.WithoutRedirects().Get("/maestro/drawing")
	if location := res.Header.Get("Location"); !strings.Contains(location, "signature=") {
		t.Errorf("location = %q, want a signed address", location)
	}

	// Another workspace has no drawing of its own, and sees nobody else's.
	outsider, _ := member(t, client, models.RoleOwner)
	client.ActingAs(&outsider).Get("/maestro/drawing").AssertStatus(404)

	// Keeping the own shape needs no new drawing.
	client.ActingAs(&setup.owner).PutJSON("/settings/maestro", map[string]any{
		"maestro_name": "Lia", "shape": "own", "eye_color": "#000000", "tone": "serious",
		"eyes": nil, "drawing": nil, "skin_color": nil,
	}).AssertNoContent()
}

func TestAnInvitationCreatesAnAccountInsideTheWorkspace(t *testing.T) {
	setup := found(t, tests.New(t))
	link := token(t, setup.emails, "bia@example.com")
	guest := setup.client.NewBrowser()

	// Opening it, as a mail scanner does, spends nothing.
	for range 2 {
		res := guest.Get("/invitations/" + link).AssertOK().AssertInertia("Auth/Invitation")
		res.AssertProp("offer.state", "register").AssertProp("offer.workspace", "Acme").
			AssertProp("offer.email", "bia@example.com").AssertProp("offer.name", "Bia Souza")
		if res.Header.Get("Referrer-Policy") != "no-referrer" {
			t.Error("the link may travel to another page")
		}
	}
	guest.PostJSON("/invitation-acceptances", map[string]any{"token": link}).AssertInvalid("name", "password")

	chosen := map[string]any{
		"token": link, "name": "Bia", "password": secret, "password_confirmation": secret,
	}
	guest.PostJSON("/invitation-acceptances", chosen).AssertNoContent().AssertAuthenticated()
	guest.Get("/").AssertOK().AssertInertia("Home").AssertProp("workspace.id", setup.id)
	setup.client.AssertDatabaseHas("workspace_members", db.Values{
		"workspace_id": setup.id, "role": "operator", "position": "Designer",
	})
	setup.client.AssertDatabaseCount("workspaces", 1)

	again := setup.client.NewBrowser()
	again.Get("/invitations/"+link).AssertProp("offer.state", "used").AssertProp("offer.email", "")
	again.PostJSON("/invitation-acceptances", chosen).AssertInvalid("token")
}

func TestAConfirmedAccountSignsInBeforeAccepting(t *testing.T) {
	client := tests.New(t)
	existing := account(t, client)
	setup := found(t, client, map[string]any{"invitations": []any{person(existing.Email)}})
	link := token(t, setup.emails, existing.Email)
	guest := client.NewBrowser()

	guest.Get("/invitations/"+link).AssertProp("offer.state", "login")
	guest.PostJSON("/invitation-acceptances", map[string]any{
		"token": link, "name": "Intruder", "password": secret + "x", "password_confirmation": secret + "x",
	}).AssertInvalid("token")

	// The owner, signed in with another address, cannot take it.
	client.ActingAs(&setup.owner).Get("/invitations/"+link).AssertProp("offer.state", "other_account")
	client.ActingAs(&setup.owner).PostJSON("/invitation-acceptances", map[string]any{"token": link}).
		AssertInvalid("token")

	guest.PostJSON("/login", signIn(existing.Email, secret)).AssertNoContent()
	guest.WithoutRedirects().Get("/continue").AssertRedirect("http://example.com/invitations/" + link)
	guest.Get("/invitations/"+link).AssertProp("offer.state", "accept")
	guest.PostJSON("/invitation-acceptances", map[string]any{"token": link}).AssertNoContent()
	guest.Get("/").AssertOK().AssertInertia("Home")
}

func TestAnUnconfirmedAccountTakesTheInviteesPassword(t *testing.T) {
	client := tests.New(t)
	squatter := account(t, client, unverified)
	setup := found(t, client, map[string]any{"invitations": []any{person(squatter.Email)}})
	link := token(t, setup.emails, squatter.Email)
	guest := client.NewBrowser()
	chosen := "another-long-password"

	guest.Get("/invitations/"+link).AssertProp("offer.state", "register")
	guest.PostJSON("/invitation-acceptances", map[string]any{
		"token": link, "name": "Bia", "password": chosen, "password_confirmation": chosen,
	}).AssertNoContent()

	client.NewBrowser().PostJSON("/login", signIn(squatter.Email, secret)).AssertInvalid("email")
	client.NewBrowser().PostJSON("/login", signIn(squatter.Email, chosen)).AssertNoContent()
}

func TestSomeoneAlreadyInTheWorkspaceCannotJoinItAgain(t *testing.T) {
	client := tests.New(t)
	invited := account(t, client)
	setup := found(t, client, map[string]any{"invitations": []any{person(invited.Email)}})
	link := token(t, setup.emails, invited.Email)
	join(t, client, invited, models.RoleOperator, models.Workspace{ID: setup.id})

	signedIn := client.NewBrowser().ActingAs(&invited)
	signedIn.Get("/invitations/"+link).AssertProp("offer.state", "member")
	signedIn.PostJSON("/invitation-acceptances", map[string]any{"token": link}).AssertInvalid("token")
	client.AssertDatabaseHas("workspace_invitations", db.Values{"workspace_id": setup.id, "accepted_at": nil})
}

func TestAnExpiredRevokedOrUnknownLinkDoesNothing(t *testing.T) {
	client := tests.New(t)
	client.Freeze()
	setup := found(t, client)
	link := token(t, setup.emails, "bia@example.com")
	guest := client.NewBrowser()
	chosen := map[string]any{"token": link, "name": "Bia", "password": secret, "password_confirmation": secret}

	guest.Get("/invitations/unknown").AssertProp("offer.state", "invalid")
	client.Travel(7 * 24 * time.Hour)
	guest.Get("/invitations/"+link).AssertProp("offer.state", "expired")
	guest.PostJSON("/invitation-acceptances", chosen).AssertInvalid("token")

	invitation, err := model.Query[models.WorkspaceInvitation]().Where("workspace_id", "=", setup.id).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	owner := client.NewBrowser().ActingAs(&setup.owner)
	owner.Get("/settings/team").AssertProp("team.invitations.0.status", "expired")
	owner.DeleteJSON("/settings/team/invitations/" + strconv.FormatInt(invitation.ID, 10)).AssertNoContent()
	guest.Get("/invitations/"+link).AssertProp("offer.state", "invalid")
}

func TestTheSettingsAreTheOwnersAlone(t *testing.T) {
	client := tests.New(t)
	operator, workspace := member(t, client, models.RoleOperator)
	signedIn := client.ActingAs(&operator)

	for _, target := range []string{
		"/onboarding/ready", "/settings/workspace", "/settings/maestro", "/settings/autonomy", "/settings/kanban",
		"/settings/team",
	} {
		signedIn.GetJSON(target).AssertForbidden()
		client.NewBrowser().WithoutRedirects().Get(target).AssertRedirectToRoute("login")
	}
	signedIn.PutJSON("/settings/autonomy", map[string]any{"autonomy": "low"}).AssertForbidden()
	signedIn.PutJSON("/settings/kanban", map[string]any{"columns": []any{}}).AssertForbidden()
	signedIn.PostJSON("/settings/team/invitations", person("x@example.com")).AssertForbidden()
	signedIn.PutJSON("/settings/team/visibility", map[string]any{"visibility": "all"}).AssertForbidden()
	signedIn.PutJSON("/settings/workspace", map[string]any{"workspace_name": "Mine", "color": "#000000"}).
		AssertForbidden()
	client.AssertDatabaseEmpty("workspace_invitations")
	client.AssertDatabaseHas("workspaces", db.Values{"id": workspace.ID, "name": workspace.Name})

	signedIn.WithoutRedirects().Get("/settings").AssertRedirectToRoute("settings.account")
	signedIn.Get("/settings/account").AssertOK().AssertInertia("Settings/Account").
		AssertProp("account.email", operator.Email)
	owner, _ := member(t, client, models.RoleOwner)
	client.ActingAs(&owner).WithoutRedirects().Get("/settings").AssertRedirectToRoute("settings.workspace")
}

func TestAnOwnerChangesTheWorkspaceTheMaestroAndTheTeam(t *testing.T) {
	base := tests.New(t)
	setup := found(t, base)
	client := setup.client

	client.Get("/settings/workspace").AssertInertia("Settings/Workspace").AssertProp("settings.about", "We make things.")
	client.PutJSON("/settings/workspace", map[string]any{"workspace_name": "Acme 2", "color": "#112233", "about": ""}).
		AssertNoContent()
	client.AssertDatabaseHas("workspaces", db.Values{"id": setup.id, "name": "Acme 2", "about": nil})

	client.Get("/settings/maestro").AssertInertia("Settings/Maestro").AssertProp("maestro.name", "Tom")
	client.PutJSON("/settings/maestro", map[string]any{
		"maestro_name": "Lia", "shape": "blue", "eye_color": "#000000", "tone": "serious",
		"eyes": map[string]any{"x": 0, "y": 0, "scale": 1, "spread": 0}, "drawing": nil, "skin_color": nil,
	}).AssertNoContent()
	client.PutJSON("/settings/autonomy", map[string]any{"autonomy": "lowest"}).AssertNoContent()
	client.Get("/settings/autonomy").AssertProp("maestro.autonomy", "lowest").AssertProp("maestro.name", "Lia")
	client.PutJSON("/settings/team/visibility", map[string]any{"visibility": "own"}).AssertNoContent()
	client.Get("/settings/team").AssertInertia("Settings/Team").
		AssertProp("team.visibility", "own").AssertProp("team.invitations.0.status", "sent")

	// Up to the limit, counting who was already invited.
	client.PostJSON("/settings/team/invitations", person("bia@example.com")).AssertInvalid("email")
	client.PostJSON("/settings/team/invitations", person(setup.owner.Email)).AssertInvalid("email")
	for i := range 14 {
		base.NewBrowser().ActingAs(&setup.owner).WithIP("10.0.0."+strconv.Itoa(i+1)).
			PostJSON("/settings/team/invitations", person("p"+strconv.Itoa(i)+"@example.com")).AssertStatus(201)
	}
	client.PostJSON("/settings/team/invitations", person("one-more@example.com")).AssertInvalid("email")
	client.AssertDatabaseCount("workspace_invitations", 15)
}

func TestAnOwnerChangesWhatAPersonDoes(t *testing.T) {
	setup := found(t, tests.New(t))
	client := setup.client
	ctx := client.Context()
	invitation, err := model.Query[models.WorkspaceInvitation]().Where("workspace_id", "=", setup.id).First(ctx)
	if err != nil {
		t.Fatal(err)
	}
	pending := "/settings/team/invitations/" + strconv.FormatInt(invitation.ID, 10)
	link := token(t, setup.emails, "bia@example.com")

	client.PutJSON(pending, map[string]any{"name": "Bia S.", "role": "operator", "position": "Lead", "responsibilities": "Design"}).
		AssertNoContent()
	client.Get("/settings/team").AssertProp("team.invitations.0.position", "Lead")

	// Another owner reaches none of it.
	outsider, _ := member(t, client, models.RoleOwner)
	other := client.NewBrowser().ActingAs(&outsider)
	other.PutJSON(pending, map[string]any{"name": "Xavier", "role": "operator", "position": "X"}).AssertNotFound()
	other.DeleteJSON(pending).AssertNotFound()

	client.NewBrowser().PostJSON("/invitation-acceptances", map[string]any{
		"token": link, "name": "Bia", "password": secret, "password_confirmation": secret,
	}).AssertNoContent()
	joined, err := model.Query[models.WorkspaceMember]().
		Where("workspace_id", "=", setup.id).Where("role", "=", models.RoleOperator).First(ctx)
	if err != nil {
		t.Fatal(err)
	}
	target := "/settings/team/members/" + strconv.FormatInt(joined.ID, 10)
	owner := client.NewBrowser().ActingAs(&setup.owner)

	// What was accepted is no longer an invitation.
	owner.DeleteJSON(pending).AssertNotFound()
	owner.PutJSON(target, map[string]any{"role": "operator", "position": "Head of design", "responsibilities": ""}).AssertNoContent()
	owner.Get("/settings/team").AssertProp("team.members.1.position", "Head of design")
	other.PutJSON(target, map[string]any{"role": "operator", "position": "X"}).AssertNotFound()
	client.AssertDatabaseHas("workspace_members", db.Values{"id": joined.ID, "position": "Head of design"})
}

func TestAPersonChangesTheirNameAndPassword(t *testing.T) {
	client := tests.New(t)
	user := account(t, client)
	join(t, client, user, models.RoleOperator, client.Create(factories.Workspace))
	client.PostJSON("/login", signIn(user.Email, secret)).AssertNoContent()
	other := client.NewBrowser()
	other.PostJSON("/login", signIn(user.Email, secret)).AssertNoContent()

	client.PutJSON("/settings/account", map[string]any{"name": "New Name", "email": "other@example.com"}).
		AssertNoContent()
	client.AssertDatabaseHas("users", db.Values{"id": user.ID, "name": "New Name", "email": user.Email})

	chosen := "another-long-password"
	client.PutJSON("/settings/account/password", map[string]any{
		"current_password": "wrong-password", "password": chosen, "password_confirmation": chosen,
	}).AssertInvalid("current_password")
	client.PutJSON("/settings/account/password", map[string]any{
		"current_password": secret, "password": chosen, "password_confirmation": chosen,
	}).AssertNoContent()

	client.Get("/settings/account").AssertOK()
	other.WithoutRedirects().Get("/settings/account").AssertRedirectToRoute("login")
	client.NewBrowser().PostJSON("/login", signIn(user.Email, chosen)).AssertNoContent()
}

func TestOnlyTheOwnerListensToTheSetupOfAWorkspace(t *testing.T) {
	client := tests.New(t, withReverb)
	owner, mine := member(t, client, models.RoleOwner)
	operator, _ := member(t, client, models.RoleOperator, mine)
	outsider, _ := member(t, client, models.RoleOwner)
	channel := workspaces.SetupChannel(mine.ID)

	subscribe(client.NewBrowser().ActingAs(&owner), channel).AssertOK()
	subscribe(client.NewBrowser().ActingAs(&operator), channel).AssertForbidden()
	subscribe(client.NewBrowser().ActingAs(&outsider), channel).AssertForbidden()
	subscribe(client.NewBrowser(), channel).AssertForbidden()
}
