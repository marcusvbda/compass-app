package feature_test

import (
	"context"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/audit"
	"app/database/factories"
	"app/models"
	"app/photos"
	"app/tests"
	"app/workspaces"
)

// look is what the workspace's settings screen sends, with changes applied.
func look(changes ...map[string]any) map[string]any {
	all := map[string]any{"workspace_name": "Acme", "color": "#17b765", "about": "", "logo_color": nil}
	for _, change := range changes {
		for field, value := range change {
			all[field] = value
		}
	}

	return all
}

func logos(t *testing.T, client *laraveltest.Client, workspaceID int64) []string {
	t.Helper()

	return filesUnder(t, client, "workspaces/"+strconv.FormatInt(workspaceID, 10)+"/logo")
}

func TestAnOwnerGivesTheWorkspaceALogo(t *testing.T) {
	client, user, workspace := signedIn(t)
	prefix := "workspaces/" + strconv.FormatInt(workspace.ID, 10) + "/logo/"

	client.PutJSON("/settings/workspace", look(map[string]any{"logo": photo(t), "logo_color": "#ABCDEF"})).
		AssertNoContent()
	stored := logos(t, client, workspace.ID)
	if len(stored) != 1 || !strings.HasPrefix(stored[0], prefix) || !strings.HasSuffix(stored[0], ".jpg") {
		t.Fatalf("files = %v, want one under %s", stored, prefix)
	}
	first := stored[0]
	client.AssertDatabaseHas("workspaces", db.Values{"id": workspace.ID, "logo_color": "#abcdef"})
	client.AssertDatabaseHas("audit_events", db.Values{
		"action": audit.WorkspaceUpdated, "actor_user_id": user.ID, "workspace_id": workspace.ID,
	})
	address := *client.Find[models.Workspace](workspace.ID).LogoURL()

	res := page(reload(client, user.ID), "/settings/workspace")
	res.AssertProp("settings.logoUrl", address).AssertProp("settings.logoColor", "#abcdef")
	res.AssertProp("workspace.logoUrl", address).AssertProp("workspace.logoColor", "#abcdef")
	res.AssertProp("workspaces.0.logoUrl", address).AssertDontSee(prefix).AssertDontSee("logo_path")

	// Left out, the logo stays. A null color follows the workspace's again.
	client.PutJSON("/settings/workspace", look()).AssertNoContent()
	if kept := logos(t, client, workspace.ID); !slices.Equal(kept, []string{first}) {
		t.Fatalf("files = %v, want %s kept", kept, first)
	}
	client.AssertDatabaseHas("workspaces", db.Values{"id": workspace.ID, "logo_color": nil})

	client.PutJSON("/settings/workspace", look(map[string]any{"logo": photo(t)})).AssertNoContent()
	client.Disk("local").AssertMissing(first)
	stored = logos(t, client, workspace.ID)
	if len(stored) != 1 || stored[0] == first {
		t.Fatalf("files = %v, want the new one alone", stored)
	}
	if changed := *client.Find[models.Workspace](workspace.ID).LogoURL(); changed == address {
		t.Error("the address did not change with the logo")
	}

	client.PutJSON("/settings/workspace", look(map[string]any{"logo": nil})).AssertNoContent()
	client.Disk("local").AssertMissing(stored[0])
	if url := client.Find[models.Workspace](workspace.ID).LogoURL(); url != nil {
		t.Errorf("url = %q, want none", *url)
	}
}

func TestALogoIsRefusedByWhatItIsAndWhoSendsIt(t *testing.T) {
	client, user, workspace := signedIn(t)

	for name, bad := range map[string]string{
		"another type": dataURL("image/png", jpegOf(t, 16, 16)),
		"text":         dataURL("image/jpeg", []byte("<svg onload=alert(1)/>")),
		"too wide":     dataURL("image/jpeg", jpegOf(t, photos.MaxSide+1, 16)),
		"an address":   "https://example.com/logo.jpg",
	} {
		res := client.NewBrowser().ActingAs(&user).
			PutJSON("/settings/workspace", look(map[string]any{"logo": bad}))
		if res.AssertInvalid("logo"); t.Failed() {
			t.Fatalf("accepted %s", name)
		}
	}
	for _, bad := range []any{"red", "#fff", "1d4ed8"} {
		client.NewBrowser().ActingAs(&user).PutJSON("/settings/workspace", look(map[string]any{"logo_color": bad})).
			AssertInvalid("logo_color")
	}
	client.NewBrowser().ActingAs(&user).
		PutJSON("/settings/workspace", look(map[string]any{"logo": strings.Repeat("a", 300<<10)})).
		AssertStatus(http.StatusRequestEntityTooLarge)

	operator, _ := member(t, client, models.RoleOperator, workspace)
	client.NewBrowser().ActingAs(&operator).
		PutJSON("/settings/workspace", look(map[string]any{"logo": photo(t)})).
		AssertForbidden()

	if stored := filesUnder(t, client, "workspaces"); len(stored) != 0 {
		t.Errorf("files = %v, want none", stored)
	}
}

func TestAChangeThatCannotBeSavedLeavesNoLogoBehind(t *testing.T) {
	client, user, workspace := signedIn(t)
	client.PutJSON("/settings/workspace", look(map[string]any{"logo": photo(t)})).AssertNoContent()
	before := logos(t, client, workspace.ID)

	// The database refuses the color, after the new file was written.
	wrong := "red"
	err := workspaces.Update(client.Context(), workspace.ID, user.ID,
		workspaces.Details{Name: "Acme", AccentColor: "#17b765", LogoColor: &wrong},
		photos.Change{New: jpegOf(t, 8, 8)}, audit.Origin{})
	if err == nil {
		t.Fatal("the database accepted a color that is not one")
	}

	if after := logos(t, client, workspace.ID); !slices.Equal(after, before) {
		t.Errorf("files = %v, want %v as before", after, before)
	}
}

func TestTheDatabaseRefusesALogoColorThatIsNotOne(t *testing.T) {
	client := tests.New(t)
	ctx := committing(t, client)

	color := "#ABCDEF"
	rejects(t, ctx, "workspaces_logo_color_check", func(ctx context.Context) error {
		return model.Create(ctx, &models.Workspace{Name: "Acme", LogoColor: &color})
	})
}

func TestALogoIsSeenByTheWorkspacesMembersAlone(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	ana, studio := member(t, client, models.RoleOwner)
	bia, _ := member(t, client, models.RoleOperator, studio)
	caio, _ := member(t, client, models.RoleOwner)
	client.NewBrowser().ActingAs(&ana).
		PutJSON("/settings/workspace", look(map[string]any{"logo": photo(t)})).AssertNoContent()
	address := *client.Find[models.Workspace](studio.ID).LogoURL()

	sees := func(browser *laraveltest.Client) {
		t.Helper()
		redirect := browser.WithoutRedirects().Get(address).AssertFound()
		if got := redirect.Header.Get("Cache-Control"); got != "private, no-store" {
			t.Errorf("Cache-Control = %q", got)
		}
		location := redirect.Header.Get("Location")
		if !strings.Contains(location, "signature=") {
			t.Fatalf("location = %q, want a signed address", location)
		}
		res := browser.NewBrowser().Get(location).AssertOK()
		if got := res.Header.Get("Content-Type"); got != "image/jpeg" {
			t.Errorf("Content-Type = %q", got)
		}
	}

	sees(client.NewBrowser().ActingAs(&ana))
	sees(client.NewBrowser().ActingAs(&bia))
	client.NewBrowser().ActingAs(&caio).Get(address).AssertNotFound()

	// The switcher shows it while another workspace is the one in use.
	elsewhere := client.Create(factories.Workspace)
	join(t, client, bia, models.RoleOperator, elsewhere)
	asBia := client.NewBrowser().ActingAs(&bia)
	enter(asBia, elsewhere.ID).AssertNoContent()
	sees(asBia)
	page(asBia, "/settings/account").AssertProp("workspaces.0.logoUrl", address).
		AssertProp("workspaces.1.logoUrl", nil).AssertProp("workspace.logoUrl", nil)

	// A visitor is sent to sign in.
	visitor := client.NewBrowser().WithoutRedirects().Get(address).AssertFound()
	if got := visitor.Header.Get("Location"); !strings.HasSuffix(got, "/login") {
		t.Errorf("location = %q, want the login", got)
	}

	// Removed from the team, gone from the next request on.
	asAna := client.NewBrowser().ActingAs(&ana)
	asAna.DeleteJSON(place(t, client, studio, bia)).AssertNoContent()
	asBia.Get(address).AssertNotFound()

	// No logo, and no such workspace, answer alike.
	asAna.Get("/workspaces/" + strconv.FormatInt(elsewhere.ID, 10) + "/logo").AssertNotFound()
	asAna.Get("/workspaces/999999/logo").AssertNotFound()
	asAna.Get("/workspaces/x/logo").AssertNotFound()
}

func TestTheOnboardingSavesTheLogoOnce(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	setup := found(t, client, map[string]any{"logo": photo(t), "logo_color": "#8a3df0"})

	stored := logos(t, client, setup.id)
	if len(stored) != 1 {
		t.Fatalf("files = %v, want the logo", stored)
	}
	client.AssertDatabaseHas("workspaces", db.Values{"id": setup.id, "logo_color": "#8a3df0", "logo_path": stored[0]})

	// Sending the answers again keeps the one stored.
	client.NewBrowser().ActingAs(&setup.owner).
		PostJSON("/onboarding", answers(map[string]any{"logo": photo(t)})).AssertNoContent()
	if again := logos(t, client, setup.id); !slices.Equal(again, stored) {
		t.Errorf("files = %v, want %v", again, stored)
	}
}

func TestARefusedLogoMakesNoWorkspace(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	founder := account(t, client)

	client.ActingAs(&founder).
		PostJSON("/onboarding", answers(map[string]any{"logo": dataURL("image/jpeg", []byte("no"))})).
		AssertInvalid("logo")

	client.AssertDatabaseCount("workspaces", 0)
	if stored := filesUnder(t, client, "workspaces"); len(stored) != 0 {
		t.Errorf("files = %v, want none", stored)
	}
}
