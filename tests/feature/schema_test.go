package feature_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

// committing returns a context on a pool of its own, opened on the test
// database the way the application opens one. The test client's connection is
// a single transaction that skips Database.Init, so neither concurrency nor the
// session settings can be observed through it. Whatever is written here is
// committed, and the test must remove it.
func committing(t *testing.T, client *laraveltest.Client) context.Context {
	t.Helper()

	database := config.From(client.Context()).Database

	pool, err := db.Open(db.Config{
		URL:            database.URL,
		Password:       database.Password,
		Init:           database.Init,
		MaxConnections: 3,
	}, postgres.Driver)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := pool.Close(); err != nil {
			t.Errorf("close the pool: %v", err)
		}
	})

	// The application stays, for what the domain reads from its dictionary.
	return pool.Context(context.WithoutCancel(client.Context()))
}

// rejects runs write in a transaction of its own and checks which rule refused
// it.
func rejects(t *testing.T, ctx context.Context, rule string, write func(ctx context.Context) error) {
	t.Helper()

	err := db.Transaction(ctx, write)
	if err == nil {
		t.Fatalf("expected %s to refuse the write", rule)
	}
	if !strings.Contains(err.Error(), rule) {
		t.Fatalf("expected %s to refuse the write, got: %v", rule, err)
	}
}

func insertMember(workspaceID, userID int64, role models.Role) func(context.Context) error {
	return func(ctx context.Context) error {
		return model.Create(ctx, &models.WorkspaceMember{
			WorkspaceID: workspaceID, UserID: userID, Role: role, ParticipatesInOperation: true,
		})
	}
}

func TestTheDatabaseRefusesInvalidUsers(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	existing := client.Create(factories.User)

	insert := func(name, email string) func(context.Context) error {
		return func(ctx context.Context) error {
			return model.Create(ctx, &models.User{Name: name, Email: email, Password: "hashed"})
		}
	}

	rejects(t, ctx, "users_name_check", insert("   ", "blank@example.com"))
	rejects(t, ctx, "users_email_check", insert("Upper", "Upper@Example.com"))
	rejects(t, ctx, "users_email_unique", insert("Twin", existing.Email))
}

func TestTheDatabaseRefusesInvalidMemberships(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	owner := client.Create(factories.User)
	other := client.Create(factories.User)
	first := client.Create(factories.Workspace)
	second := client.Create(factories.Workspace)

	if err := insertMember(first.ID, owner.ID, models.RoleOwner)(ctx); err != nil {
		t.Fatal(err)
	}

	rejects(t, ctx, "workspaces_name_check", func(ctx context.Context) error {
		return model.Create(ctx, &models.Workspace{Name: " "})
	})
	rejects(t, ctx, "workspaces_created_by_user_id_creation_key_unique", func(ctx context.Context) error {
		key := anotherKey
		for range 2 {
			workspace := models.Workspace{Name: "Twice", CreatedByUserID: &owner.ID, CreationKey: &key}
			if err := model.Create(ctx, &workspace); err != nil {
				return err
			}
		}

		return nil
	})
	rejects(t, ctx, "workspace_members_workspace_id_user_id_unique", insertMember(first.ID, owner.ID, models.RoleOperator))
	rejects(t, ctx, "workspace_members_owner_workspace_unique", insertMember(first.ID, other.ID, models.RoleOwner))
	rejects(t, ctx, "workspace_members_role_check", insertMember(second.ID, other.ID, "guest"))
	rejects(t, ctx, "workspace_members_participation_check", func(ctx context.Context) error {
		return model.Create(ctx, &models.WorkspaceMember{
			WorkspaceID: second.ID, UserID: other.ID, Role: models.RoleOperator,
		})
	})
	rejects(t, ctx, "workspace_members_user_id_foreign", insertMember(second.ID, other.ID+1_000_000, models.RoleOperator))
	rejects(t, ctx, "workspace_members_user_id_foreign", func(ctx context.Context) error {
		_, err := db.Exec(ctx, "delete from users where id = ?", owner.ID)

		return err
	})

	// A person may belong to any number of workspaces.
	if err := insertMember(second.ID, owner.ID, models.RoleOperator)(ctx); err != nil {
		t.Fatal(err)
	}

	if _, err := db.Exec(ctx, "delete from workspaces where id = ?", first.ID); err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseMissing("workspace_members", db.Values{"workspace_id": first.ID})
}

func TestConcurrentRequestsCannotPassTheOwnedLimit(t *testing.T) {
	// Real concurrency needs two connections, so these rows are committed and
	// removed afterwards.
	ctx := committing(t, tests.New(t))

	user := models.User{Name: "Concurrent", Email: "concurrent-owner@example.com", Password: "hashed"}
	if err := model.Create(ctx, &user); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		for _, statement := range []string{
			"delete from workspaces where id in (select workspace_id from workspace_members where user_id = ?)",
			"delete from users where id = ?",
		} {
			if _, err := db.Exec(ctx, statement, user.ID); err != nil {
				t.Errorf("clean up: %v", err)
			}
		}
	})

	results := make(chan error, workspaces.MaxOwned+1)
	for range cap(results) {
		go func() {
			_, err := workspaces.Create(ctx, user.ID, "", workspaces.Details{Name: "Mine"}, workspaces.Duties{})
			results <- err
		}()
	}

	succeeded, refused := 0, 0
	for range cap(results) {
		switch err := <-results; {
		case err == nil:
			succeeded++
		case errors.Is(err, workspaces.ErrOwnedLimit):
			refused++
		default:
			t.Fatal(err)
		}
	}

	if succeeded != workspaces.MaxOwned || refused != 1 {
		t.Fatalf("expected %d created and one refusal, got %d and %d", workspaces.MaxOwned, succeeded, refused)
	}
}

func TestTheDatabaseKeepsOneLiveConfirmationTokenPerUser(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	user := client.Create(factories.User)
	now := date.Now(ctx)

	insert := func(hash string, expiresAt time.Time) func(context.Context) error {
		return func(ctx context.Context) error {
			return model.Create(ctx, &models.EmailVerificationToken{
				UserID:    user.ID,
				TokenHash: strings.Repeat(hash, 64),
				Email:     user.Email,
				IssuedAt:  now,
				ExpiresAt: expiresAt,
			})
		}
	}

	rejects(t, ctx, "email_verification_tokens_expires_at_check", insert("a", now))

	if err := insert("a", now.Add(time.Hour))(ctx); err != nil {
		t.Fatal(err)
	}
	rejects(t, ctx, "email_verification_tokens_user_id_unique", insert("b", now.Add(time.Hour)))
}

func TestTheAuditTrailOnlyAcceptsNewRecords(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	event := models.AuditEvent{Action: "account.login", Result: models.AuditSuccess}
	if err := model.Create(ctx, &event); err != nil {
		t.Fatal(err)
	}

	rejects(t, ctx, "audit_events_result_check", func(ctx context.Context) error {
		return model.Create(ctx, &models.AuditEvent{Action: "account.login", Result: "maybe"})
	})

	for _, statement := range []string{
		"update audit_events set result = 'denied'",
		"delete from audit_events",
		"truncate audit_events",
	} {
		rejects(t, ctx, "audit_events is append-only", func(ctx context.Context) error {
			_, err := db.Exec(ctx, statement)

			return err
		})
	}

	client.AssertDatabaseHas("audit_events", db.Values{"id": event.ID, "result": "success"})
}

func TestEveryConnectionHasQueryTimeouts(t *testing.T) {
	ctx := committing(t, tests.New(t))

	for setting, expected := range map[string]string{
		"statement_timeout":                   "15s",
		"lock_timeout":                        "5s",
		"idle_in_transaction_session_timeout": "30s",
	} {
		value, err := db.SelectOne[string](ctx, "select current_setting(?)", setting)
		if err != nil {
			t.Fatal(err)
		}
		if value != expected {
			t.Errorf("%s = %q, want %q", setting, value, expected)
		}
	}
}

func TestReadinessReportsTheDatabase(t *testing.T) {
	tests.New(t).Get("/ready").AssertOK().AssertExactJSON(map[string]any{"status": "ok"})
}
