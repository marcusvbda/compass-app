package feature_test

import (
	"errors"
	"maps"
	"strings"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/demo"
	"app/models"
	"app/services"
	"app/tests"
)

func seedEnv(overrides map[string]string) laraveltest.Option {
	values := map[string]string{
		"SEED_OWNER_NAME":          "Owner",
		"SEED_OWNER_EMAIL":         "Owner@Example.com",
		"SEED_OWNER_PASSWORD":      "owner-password",
		"SEED_OPERATOR_NAME":       "Operator",
		"SEED_OPERATOR_EMAIL":      "operator@example.com",
		"SEED_OPERATOR_PASSWORD":   "operator-password",
		"SEED_UNVERIFIED_NAME":     "Pending",
		"SEED_UNVERIFIED_EMAIL":    "pending@example.com",
		"SEED_UNVERIFIED_PASSWORD": "pending-password",
	}
	maps.Copy(values, overrides)

	return laraveltest.Env(values)
}

func TestSeedingTwiceChangesNothing(t *testing.T) {
	client := tests.New(t, seedEnv(nil))
	client.Seed()

	owner, err := model.Query[models.User]().Where("email", "=", "owner@example.com").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if !hash.Check("owner-password", owner.Password) || owner.EmailVerifiedAt == nil {
		t.Fatal("the owner should be confirmed and able to sign in with the configured password")
	}

	client.Seed()

	client.AssertDatabaseCount("users", 3)
	// The sample accounts start without a workspace, to go through the onboarding.
	client.AssertDatabaseEmpty("workspaces")
	client.AssertDatabaseEmpty("workspace_members")
	client.AssertDatabaseHas("users", db.Values{"id": owner.ID, "password": owner.Password})
	client.AssertDatabaseHas("users", db.Values{"email": "pending@example.com", "email_verified_at": nil})
}

func TestTheUnverifiedAccountIsOptional(t *testing.T) {
	client := tests.New(t, seedEnv(map[string]string{"SEED_UNVERIFIED_EMAIL": ""}))
	client.Seed()

	client.AssertDatabaseCount("users", 2)
}

func TestSeedingNamesTheMissingValue(t *testing.T) {
	client := tests.New(t, seedEnv(map[string]string{"SEED_OPERATOR_PASSWORD": ""}))

	err := demo.SeedAccounts(client.Context(), services.From(client.Context()).Demo)
	if err == nil || !strings.Contains(err.Error(), "SEED_OPERATOR_PASSWORD") {
		t.Fatalf("expected the missing variable to be named, got: %v", err)
	}

	client.AssertDatabaseEmpty("users")
}

func TestSampleAccountsAreNeverSeededInProduction(t *testing.T) {
	client := tests.New(t, seedEnv(map[string]string{
		"APP_ENV": "production", "MAIL_MAILER": "resend", "AI_PROVIDER": "anthropic", "AI_TRANSCRIPTION_PROVIDER": "openai",
	}))
	ctx := client.Context()
	settings := services.From(ctx).Demo

	for _, seed := range []error{
		demo.SeedAccounts(ctx, settings),
		demo.SeedUnverifiedAccount(ctx, settings),
	} {
		if !errors.Is(seed, demo.ErrEnvironment) {
			t.Fatalf("expected the environment guard, got: %v", seed)
		}
	}

	client.AssertDatabaseEmpty("users")
}
