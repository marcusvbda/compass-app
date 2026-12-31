package feature_test

import (
	"testing"

	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

func TestTheHomeNeedsASignIn(t *testing.T) {
	client := tests.New(t)

	client.WithoutRedirects().Get("/").AssertRedirectToRoute("login")
}

func TestTheHomeTellsEachMemberTheirRole(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	operator, _ := member(t, client, models.RoleOperator, workspace)

	client.ActingAs(&owner).Get("/").AssertOK().AssertInertia("Home").AssertProp("workspace.role", "owner")
	home := client.ActingAs(&operator).Get("/").AssertOK().AssertInertia("Home")
	home.AssertProp("workspace.role", "operator").AssertProp("maestro.name", "Tom")
	// What the owner decides about the maestro stays in the owner's settings.
	home.AssertPropMissing("maestro.autonomy").AssertPropMissing("maestro.tone")
}

func TestTheHomeShowsTheMaestroOfTheCurrentWorkspaceOnly(t *testing.T) {
	client := tests.New(t)
	ana, own := member(t, client, models.RoleOwner)
	other := client.Create(factories.Workspace)
	join(t, client, ana, models.RoleOperator, other)
	foreign := client.Create(factories.Workspace)
	for workspace, name := range map[int64]string{own.ID: "Nina", other.ID: "Otto", foreign.ID: "Zeca"} {
		err := model.Create(client.Context(), &models.Maestro{
			WorkspaceID: workspace, Name: name, Shape: "pink", EyeColor: "#6b3a1e", Tone: "light", Autonomy: "medium",
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	in := func(workspace models.Workspace) map[string]any {
		return map[string]any{workspaces.SessionKey: workspace.ID}
	}
	signedIn := client.ActingAs(&ana)

	signedIn.WithSession(in(own)).Get("/").AssertProp("workspace.role", "owner").
		AssertProp("maestro.name", "Nina").AssertProp("maestro.shape", "pink").AssertProp("maestro.eyeColor", "#6b3a1e")
	signedIn.WithSession(in(other)).Get("/").AssertProp("workspace.role", "operator").AssertProp("maestro.name", "Otto")
	// Asking for a workspace of someone else's changes nothing.
	signedIn.WithSession(in(foreign)).Get("/").AssertDontSee("Zeca")
}
