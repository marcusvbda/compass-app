package feature_test

import (
	"errors"
	"testing"

	"go.laravel.com/mailtest"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

func TestAUserWithoutAWorkspaceIsSentToTheOnboarding(t *testing.T) {
	client := tests.New(t, withOperationalRoutes)
	user := account(t, client)
	signedIn := client.ActingAs(&user)

	signedIn.WithoutRedirects().Get("/").AssertRedirectToRoute("onboarding")
	page(signedIn, "/").AssertRedirectToRoute("onboarding")
	signedIn.Get("/onboarding").AssertOK().AssertInertia("Onboarding").AssertProp("workspace", nil)
	signedIn.GetJSON("/test/member").AssertForbidden()
	signedIn.GetJSON("/test/owner").AssertForbidden()
	client.AssertDatabaseEmpty("workspaces")
	client.AssertDatabaseEmpty("workspace_members")
}

func TestAnOwnerAtTheLimitFindsTheOnboardingClosed(t *testing.T) {
	client := tests.New(t)
	user := account(t, client)
	for range workspaces.MaxOwned {
		join(t, client, user, models.RoleOwner, client.Create(factories.Workspace))
	}
	signedIn := client.ActingAs(&user)

	signedIn.Get("/").AssertOK().AssertInertia("Home").AssertProp("canCreateWorkspace", false)
	signedIn.WithoutRedirects().Get("/onboarding").AssertRedirectToRoute("home")
}

func TestAGuestOpensTheApplicationAndMayCreateTheirOwnWorkspace(t *testing.T) {
	client := tests.New(t)
	guest, theirs := member(t, client, models.RoleOperator)
	signedIn := client.ActingAs(&guest)

	signedIn.Get("/").AssertOK().AssertInertia("Home").
		AssertProp("workspace.id", theirs.ID).AssertProp("canCreateWorkspace", true)
	signedIn.Get("/onboarding").AssertOK().AssertInertia("Onboarding")
	mailtest.New(client)
	signedIn.PostJSON("/onboarding", answers(map[string]any{"invitations": []any{}})).AssertNoContent()

	// They arrive in the new one, and keep the other.
	signedIn.Get("/").AssertProp("workspace.name", "Acme").AssertProp("workspace.role", "owner").
		AssertPropCount("workspaces", 2).AssertProp("canCreateWorkspace", workspaces.MaxOwned > 1)
}

func TestTheOnboardingNeedsAConfirmedUser(t *testing.T) {
	client := tests.New(t)
	client.WithoutRedirects().Get("/onboarding").AssertRedirectToRoute("login")

	user := account(t, client, unverified)
	client.ActingAs(&user).WithoutRedirects().Get("/onboarding").AssertRedirectToRoute("verification.notice")
}

func TestOnlyOwnedWorkspacesCountForTheLimit(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	user := account(t, client)
	for range workspaces.MaxOwned + 1 {
		join(t, client, user, models.RoleOperator, client.Create(factories.Workspace))
	}

	for range workspaces.MaxOwned {
		if _, err := workspaces.Create(ctx, user.ID, "", workspaces.Details{Name: "Mine"}, workspaces.Duties{}); err != nil {
			t.Fatal(err)
		}
	}
	_, err := workspaces.Create(ctx, user.ID, "", workspaces.Details{Name: "One too many"}, workspaces.Duties{})
	if !errors.Is(err, workspaces.ErrOwnedLimit) {
		t.Fatalf("error = %v, want the refusal of another workspace", err)
	}
	client.AssertDatabaseCount("workspaces", 2*workspaces.MaxOwned+1)

	// The limit is the domain's alone: raising it needs no migration.
	join(t, client, user, models.RoleOwner, client.Create(factories.Workspace))
}
