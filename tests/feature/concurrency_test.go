package feature_test

import (
	"context"
	"sync"
	"testing"

	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"

	"app/accounts"
	"app/audit"
	"app/models"
	"app/tests"
)

// countingMailer is a fake of accounts.Mailer.
type countingMailer struct {
	mu            sync.Mutex
	verifications int
}

func (m *countingMailer) SendEmailVerification(context.Context, models.User, string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.verifications++

	return nil
}

func (m *countingMailer) SendAccountExists(context.Context, models.User) error { return nil }

func TestTwoSignUpsAtOnceCreateOneAccount(t *testing.T) {
	// Real concurrency needs two connections, so these rows are committed and
	// removed afterwards.
	client := tests.New(t)
	database := config.From(client.Context()).Database
	pool, err := db.Open(db.Config{
		URL: database.URL, Password: database.Password, Init: database.Init, MaxConnections: 4,
	}, postgres.Driver)
	if err != nil {
		t.Fatal(err)
	}
	ctx := pool.Context(client.Context())

	const email = "two-at-once@example.com"
	t.Cleanup(func() {
		cleanup := pool.Context(context.Background())
		for _, statement := range []string{
			// The trail is append-only, so its guard is lifted to remove the
			// rows this test committed.
			"alter table audit_events disable trigger audit_events_append_only",
			"delete from audit_events where actor_user_id in (select id from users where email = 'two-at-once@example.com')",
			"alter table audit_events enable trigger audit_events_append_only",
			"delete from users where email = 'two-at-once@example.com'",
		} {
			if _, err := db.Exec(cleanup, statement); err != nil {
				t.Errorf("clean up: %v", err)
			}
		}
		if err := pool.Close(); err != nil {
			t.Errorf("close the pool: %v", err)
		}
	})

	mailer := &countingMailer{}
	service := accounts.NewService(mailer, accounts.Settings{SignUpOpen: true})
	signUp := accounts.SignUp{Name: "Ana", Email: email, Password: secret}
	start := make(chan struct{})
	results := make(chan error, 2)
	for range 2 {
		go func() {
			<-start
			results <- service.Register(ctx, signUp, audit.Origin{})
		}()
	}
	close(start)
	for range 2 {
		if err := <-results; err != nil {
			t.Errorf("sign up: %v", err)
		}
	}

	var users int
	if err := db.From(ctx).QueryRowContext(ctx, "select count(*) from users where email = $1", email).Scan(&users); err != nil {
		t.Fatal(err)
	}
	if users != 1 {
		t.Errorf("users = %d, want 1", users)
	}
	// The second finds a link younger than the cooldown, so one email leaves.
	if mailer.verifications != 1 {
		t.Errorf("confirmation emails = %d, want 1", mailer.verifications)
	}
}
