package feature_test

import (
	"testing"

	"app/models"
	"app/tests"
)

func TestAnOwnersSettingsSayWhatIsChosenInEachSection(t *testing.T) {
	setup := found(t, tests.New(t))
	client := setup.client

	client.Get("/settings/account").AssertOK().
		AssertProp("summary.maestroName", "Tom").AssertProp("summary.autonomy", "high").
		AssertProp("summary.columns", 3).AssertProp("summary.people", 1)

	// Read again once the change is saved.
	client.PutJSON("/settings/autonomy", map[string]any{"autonomy": "lowest"}).AssertNoContent()
	client.PutJSON("/settings/kanban", board(column("ready", "Na fila", nil))).AssertNoContent()
	join(t, client, account(t, client), models.RoleOperator, models.Workspace{ID: setup.id})
	client.Get("/settings/workspace").AssertProp("summary.autonomy", "lowest").
		AssertProp("summary.columns", 4).AssertProp("summary.people", 2)
}

func TestTheSettingsValuesGoToTheOwnerInTheSettingsAlone(t *testing.T) {
	client := tests.New(t)
	owner, workspace := member(t, client, models.RoleOwner)
	operator, _ := member(t, client, models.RoleOperator, workspace)

	client.ActingAs(&owner).Get("/").AssertOK().AssertPropMissing("summary")
	client.ActingAs(&operator).Get("/settings/account").AssertOK().AssertPropMissing("summary")
}

func TestTheSettingsValuesAreReadAgainWhenTheTeamChanges(t *testing.T) {
	setup := found(t, tests.New(t))

	setup.client.Get("/settings/team").AssertOK().AssertInertia("Settings/Team").
		AssertSee(`"liveProps":{"summary"`)
}
