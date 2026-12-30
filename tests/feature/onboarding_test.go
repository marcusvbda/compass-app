package feature_test

import (
	"errors"
	"testing"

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

func TestAnyMembershipOpensTheApplicationAndClosesTheOnboarding(t *testing.T) {
	for _, role := range []models.Role{models.RoleOwner, models.RoleOperator} {
		t.Run(string(role), func(t *testing.T) {
			client := tests.New(t)
			user, _ := member(t, client, role)
			signedIn := client.ActingAs(&user)

			signedIn.Get("/").AssertOK().AssertInertia("Home")
			signedIn.WithoutRedirects().Get("/onboarding").AssertRedirectToRoute("home")
		})
	}
}

func TestTheOnboardingNeedsAConfirmedUser(t *testing.T) {
	client := tests.New(t)
	client.WithoutRedirects().Get("/onboarding").AssertRedirectToRoute("login")

	user := account(t, client, unverified)
	client.ActingAs(&user).WithoutRedirects().Get("/onboarding").AssertRedirectToRoute("verification.notice")
}

func TestAUserOwnsNoMoreWorkspacesThanAllowed(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	user := client.Create(factories.User)
	// Operating in other people's workspaces does not count against the limit.
	_, other := member(t, client, models.RoleOwner)
	join(t, client, user, models.RoleOperator, other)

	for range workspaces.MaxOwned {
		if _, err := workspaces.Create(ctx, user.ID, "Mine"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := workspaces.Create(ctx, user.ID, "One too many"); !errors.Is(err, workspaces.ErrOwnedLimit) {
		t.Fatalf("error = %v, want the owned limit", err)
	}
	client.AssertDatabaseCount("workspaces", workspaces.MaxOwned+1)
}
