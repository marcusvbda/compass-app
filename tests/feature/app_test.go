package feature_test

import (
	"encoding/json"
	"testing"

	"go.laravel.com/laraveltest"

	"app/database/factories"
	"app/lang"
	"app/tests"
)

func TestTheHealthRouteAnswers(t *testing.T) {
	tests.New(t).Get("/up").AssertOK()
}

func TestThePageTitleAndLanguageComeFromConfiguration(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_NAME": "Outro Nome"}))

	user := client.Create(factories.User)

	client.ActingAs(&user).Get("/").
		AssertOK().
		AssertSee("Outro Nome</title>").
		AssertSee(`lang="pt-BR"`)
}

func TestEveryBackendTranslationIsFilled(t *testing.T) {
	raw, err := lang.Files.ReadFile("pt_BR.json")
	if err != nil {
		t.Fatal(err)
	}
	var messages map[string]any
	if err := json.Unmarshal(raw, &messages); err != nil {
		t.Fatal(err)
	}
	for key, value := range messages {
		forms, plural := value.(map[string]any)
		if !plural {
			forms = map[string]any{"text": value}
		}
		for form, text := range forms {
			if text == "" {
				t.Errorf("%q has no translation (%s)", key, form)
			}
		}
	}
}
