package feature_test

import (
	"testing"

	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

func TestTheProjectsNeedASignIn(t *testing.T) {
	client := tests.New(t)

	client.WithoutRedirects().Get("/projects").AssertRedirectToRoute("login")
}

func TestTheProjectsOpenForEachRole(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	operator, _ := member(t, client, models.RoleOperator, workspace)

	client.ActingAs(&owner).Get("/projects").AssertOK().AssertInertia("Projects").
		AssertProp("workspace.role", "owner").AssertProp("maestroName", "Tom")
	client.ActingAs(&operator).Get("/projects").AssertOK().AssertInertia("Projects").
		AssertProp("workspace.role", "operator").AssertPropMissing("maestroName")
}

func TestTheProjectsNameTheMaestroOfTheCurrentWorkspaceOnly(t *testing.T) {
	client := tests.New(t)
	ana, own := member(t, client, models.RoleOwner)
	other := client.Create(factories.Workspace)
	join(t, client, ana, models.RoleOwner, other)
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

	signedIn.WithSession(in(own)).Get("/projects").AssertProp("maestroName", "Nina")
	signedIn.WithSession(in(other)).Get("/projects").AssertProp("maestroName", "Otto")
	// Asking for a workspace of someone else's changes nothing.
	signedIn.WithSession(in(foreign)).Get("/projects").AssertDontSee("Zeca")
}
