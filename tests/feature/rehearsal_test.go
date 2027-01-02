package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/laraveltest"

	"app/aiscript"
	"app/models"
	"app/tests"
)

func TestTheRehearsalPlaysEveryCaseAndLeavesNoMeeting(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"AI_PROVIDER": aiscript.Name}))
	client.TravelTo(monday)
	person, workspace := member(t, client, models.RoleOwner)
	s := &scene{T: t, client: client.ActingAs(&person), person: person, workspace: workspace}

	played := client.Command(fmt.Sprintf("maestro:rehearse --workspace=%d", workspace.ID)).AssertSuccessful()
	for _, said := range []string{"== good ==", "== vague ==", "== impossible ==", "[deadline]", "== turn ==", "== injection ==", "[close]", "= plan from", "no known price"} {
		played.AssertOutputContains(said)
	}
	if left := s.count("meetings"); left != 0 {
		t.Errorf("%d meetings were left behind", left)
	}
	if s.count("ai_usage") == 0 {
		t.Error("the cost was not recorded")
	}

	client.Command(fmt.Sprintf("maestro:rehearse --workspace=%d --case=nothing", workspace.ID)).AssertFailed()
	client.Command("maestro:rehearse --workspace=999999 --case=good").AssertFailed()
}

func TestTheRehearsalIsRefusedWhereItCannotRun(t *testing.T) {
	for name, with := range map[string]map[string]string{
		"where real people are": {
			"APP_ENV": "staging", "MAIL_MAILER": "resend", "RESEND_API_KEY": "test-key", "MAIL_RECIPIENT_ALLOWLIST": "example.com",
			"AI_PROVIDER": "anthropic", "AI_TRANSCRIPTION_PROVIDER": "openai",
		},
		"with the turns left to another process": {"QUEUE_CONNECTION": "database"},
	} {
		t.Run(name, func(t *testing.T) {
			tests.New(t, laraveltest.Env(with)).Command("maestro:rehearse --workspace=1 --case=good").AssertFailed()
		})
	}
}
