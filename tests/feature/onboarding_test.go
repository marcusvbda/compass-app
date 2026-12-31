package feature_test

import (
	"errors"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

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

func TestAUserBelongsToAtMostOneWorkspace(t *testing.T) {
	for _, role := range []models.Role{models.RoleOwner, models.RoleOperator} {
		t.Run(string(role), func(t *testing.T) {
			client := tests.New(t)
			user, _ := member(t, client, role)

			_, err := workspaces.Create(client.Context(), user.ID, workspaces.Details{Name: "Another"})
			if !errors.Is(err, workspaces.ErrAlreadyMember) {
				t.Fatalf("error = %v, want the refusal of a second workspace", err)
			}
			client.AssertDatabaseCount("workspaces", 1)

			// The database holds the rule too.
			other := client.Create(factories.Workspace)
			err = model.Create(client.Context(), &models.WorkspaceMember{
				WorkspaceID: other.ID, UserID: user.ID, Role: role,
			})
			if !db.IsUniqueViolation(err) {
				t.Fatalf("error = %v, want a unique violation", err)
			}
		})
	}
}
