package feature_test

import (
	"bytes"
	"log/slog"
	"os"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/crypt"
	"go.laravel.com/db"
	"go.laravel.com/httpclienttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/mail"
	"go.laravel.com/mailtest"
	"go.laravel.com/web"

	"app/bootstrap"
	"app/models"
	"app/services"
	"app/systemmail"
	"app/tests"
)

const resetLink = "http://localhost:8000/reset-password/reset-token-123?email=ana%40example.com"

var recipient = models.User{ID: 42, Name: "Ana <script>", Email: "ana@example.com"}

// logBuffer collects the application's log lines.
type logBuffer struct {
	mu     sync.Mutex
	buffer bytes.Buffer
}

func (b *logBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()

	return b.buffer.Write(p)
}

func (b *logBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()

	return b.buffer.String()
}

// sending builds an application that delivers through Resend from the database
// queue, with the provider faked.
func sending(t *testing.T, logs *logBuffer, env map[string]string, with ...laraveltest.Option) (*laraveltest.Client, *httpclienttest.Fake) {
	t.Helper()

	vars := map[string]string{
		"MAIL_MAILER":              "resend",
		"MAIL_ALLOW_REAL_DELIVERY": "true",
		"RESEND_API_KEY":           "re_test_key",
		"QUEUE_CONNECTION":         "database",
	}
	for name, value := range env {
		vars[name] = value
	}
	logger := slog.New(web.LogHandler(slog.NewJSONHandler(logs, nil)))
	// The application's own lines go through slog's default, which a running
	// server or worker points at the application's logger.
	previous := slog.Default()
	slog.SetDefault(logger)
	t.Cleanup(func() { slog.SetDefault(previous) })

	client := tests.New(t, append([]laraveltest.Option{
		laraveltest.Env(vars),
		laraveltest.OptionFunc(func(_ testing.TB, options *laravel.Options) {
			options.Logger = logger
		}),
	}, with...)...)

	return client, httpclienttest.New(client).PreventStrayRequests()
}

func work(client *laraveltest.Client) {
	client.Command("queue:work --stop-when-empty --queue=" + systemmail.Queue).AssertSuccessful()
}

func sender(client *laraveltest.Client) *systemmail.Sender {
	return services.From(client.Context()).Mail
}

func TestEachSystemEmailRendersInPortugueseForTheConfiguredApplication(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"APP_NAME": "Outro Nome"}))
	missingKey := regexp.MustCompile(`mail\.[a-z_]+\.[a-z_]+`)

	for name, test := range map[string]struct {
		email   mail.Mailable
		subject string
		links   []string
		copies  []string
	}{
		"verification": {
			email:   systemmail.VerificationEmail{URL: "http://localhost:8000/email/verify/token-123", ReplyTo: "help@example.com"},
			subject: "Confirme seu e-mail no Outro Nome",
			links:   []string{"http://localhost:8000/email/verify/token-123"},
			copies:  []string{"Confirmar e-mail", "O link vale por 24 horas.", "E-mail automático do Outro Nome."},
		},
		"account exists": {
			email: systemmail.AccountExistsEmail{
				LoginURL:          "http://localhost:8000/login",
				ForgotPasswordURL: "http://localhost:8000/forgot-password",
			},
			subject: "Você já tem uma conta no Outro Nome",
			links:   []string{"http://localhost:8000/login", "http://localhost:8000/forgot-password"},
			copies:  []string{"Entrar", "Esqueci minha senha", "Nenhuma conta nova foi criada."},
		},
		"password reset": {
			email:   systemmail.PasswordResetEmail{URL: "http://localhost:8000/reset-password/token-123"},
			subject: "Redefina sua senha no Outro Nome",
			links:   []string{"http://localhost:8000/reset-password/token-123"},
			copies:  []string{"Redefinir senha", "O link vale por 60 minutos."},
		},
	} {
		t.Run(name, func(t *testing.T) {
			rendered, err := mail.To(mail.Addr(recipient.Email)).Render(client.Context(), test.email)
			if err != nil {
				t.Fatal(err)
			}
			if rendered.Subject != test.subject {
				t.Errorf("subject = %q, want %q", rendered.Subject, test.subject)
			}
			for format, body := range map[string]string{"html": rendered.HTML, "text": rendered.Text} {
				for _, want := range append(test.links, test.copies...) {
					if !strings.Contains(body, want) {
						t.Errorf("%s is missing %q:\n%s", format, want, body)
					}
				}
				if key := missingKey.FindString(body); key != "" {
					t.Errorf("%s shows the untranslated key %q", format, key)
				}
				if strings.Contains(body, "<img") {
					t.Errorf("%s has an image", format)
				}
			}
			if !strings.Contains(rendered.HTML, `lang="pt-BR"`) {
				t.Error("the HTML does not declare its language")
			}
		})
	}
}

func TestEmailColorsMatchTheDesignTokens(t *testing.T) {
	tokens, err := os.ReadFile(config.Root() + "/resources/css/tokens.css")
	if err != nil {
		t.Fatal(err)
	}
	client := tests.New(t)
	rendered, err := mail.To(mail.Addr(recipient.Email)).
		Render(client.Context(), systemmail.PasswordResetEmail{URL: "http://localhost:8000/x"})
	if err != nil {
		t.Fatal(err)
	}

	for _, token := range []string{"--color-brand", "--color-on-brand"} {
		found := regexp.MustCompile(token + `:\s*(#[0-9a-f]{6});`).FindSubmatch(tokens)
		if found == nil {
			t.Fatalf("tokens.css has no %s", token)
		}
		if color := string(found[1]); !strings.Contains(rendered.HTML, color) {
			t.Errorf("the email does not use %s (%s)", token, color)
		}
	}
}

func TestSystemEmailsAreQueuedWithTheirRetryPolicy(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{"MAIL_REPLY_TO": "help@example.com"}))
	emails := mailtest.New(client)
	ctx := client.Context()

	if err := sender(client).SendEmailVerification(ctx, recipient, "a/b token"); err != nil {
		t.Fatal(err)
	}
	if err := sender(client).SendAccountExists(ctx, recipient); err != nil {
		t.Fatal(err)
	}
	if err := sender(client).SendPasswordReset(ctx, recipient, resetLink); err != nil {
		t.Fatal(err)
	}

	policy := func(queued mail.QueuedEmail) bool {
		return queued.Queue == systemmail.Queue && queued.Tries == 6 && len(queued.Backoff) == 5 &&
			queued.Backoff[0] == 10*time.Second && queued.Backoff[4] == time.Hour &&
			queued.HasTo(recipient.Email)
	}
	emails.AssertQueued(func(m systemmail.VerificationEmail, queued mail.QueuedEmail) bool {
		return policy(queued) && m.URL == "http://localhost:8000/email/verify/a%2Fb%20token" &&
			m.ReplyTo == "help@example.com"
	})
	emails.AssertQueued(func(m systemmail.AccountExistsEmail, queued mail.QueuedEmail) bool {
		return policy(queued) && m.LoginURL == "http://localhost:8000/login"
	})
	emails.AssertQueued(func(m systemmail.PasswordResetEmail, queued mail.QueuedEmail) bool {
		return policy(queued) && m.URL == resetLink
	})
}

func TestAQueuedEmailReachesResendWithoutLeakingItsToken(t *testing.T) {
	logs := &logBuffer{}
	client, resend := sending(t, logs, nil)
	resend.Respond("api.resend.com/emails", httpclienttest.JSON(map[string]string{"id": "1"}))

	if err := sender(client).SendEmailVerification(client.Context(), recipient, "secret-token-123"); err != nil {
		t.Fatal(err)
	}
	resend.AssertNothingSent()
	var payload string
	if err := db.From(client.Context()).QueryRowContext(client.Context(), "select payload from jobs").Scan(&payload); err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{"secret-token-123", recipient.Email} {
		if strings.Contains(payload, secret) {
			t.Errorf("the queued job stores %q in the clear", secret)
		}
	}
	work(client)

	resend.AssertSentCount(1)
	request := resend.Sent()[0]
	if !bytes.Contains(request.Body, []byte("secret-token-123")) {
		t.Error("the email does not carry the link")
	}
	if !bytes.Contains(request.Body, []byte(`"to":["ana@example.com"]`)) || bytes.Contains(request.Body, []byte("Ana")) {
		t.Errorf("the recipient should be the address alone: %s", request.Body)
	}
	for _, secret := range []string{"secret-token-123", recipient.Email, "re_test_key"} {
		if strings.Contains(logs.String(), secret) {
			t.Errorf("the logs show %q:\n%s", secret, logs.String())
		}
	}
	if !strings.Contains(logs.String(), `"email":"verify_email","user_id":42`) {
		t.Errorf("the queued email is not logged:\n%s", logs.String())
	}
}

func TestARetryKeepsTheIdempotencyKey(t *testing.T) {
	client, resend := sending(t, &logBuffer{}, nil)
	client.Freeze()
	resend.Respond("api.resend.com/emails", httpclienttest.NewSequence(
		httpclienttest.Status(500),
		httpclienttest.JSON(map[string]string{"id": "1"}),
	))

	if err := sender(client).SendAccountExists(client.Context(), recipient); err != nil {
		t.Fatal(err)
	}
	work(client)
	client.Travel(9 * time.Second)
	work(client)
	resend.AssertSentCount(1)
	client.Travel(time.Second)
	work(client)

	resend.AssertSentCount(2)
	first, second := resend.Sent()[0], resend.Sent()[1]
	key := first.Header.Get("Idempotency-Key")
	if key == "" || key != second.Header.Get("Idempotency-Key") {
		t.Errorf("idempotency keys = %q and %q, want one key", key, second.Header.Get("Idempotency-Key"))
	}
}

func TestAPermanentRejectionIsNotRetriedAndIsLoggedSafely(t *testing.T) {
	logs := &logBuffer{}
	client, resend := sending(t, logs, nil)
	resend.Respond("api.resend.com/emails", httpclienttest.JSON(map[string]string{
		"message": "ana@example.com is not allowed",
	}).WithStatus(422))

	if err := sender(client).SendPasswordReset(client.Context(), recipient, resetLink); err != nil {
		t.Fatal(err)
	}
	work(client)
	client.Freeze().Travel(2 * time.Hour)
	work(client)

	resend.AssertSentCount(1)
	output := logs.String()
	if !strings.Contains(output, `"msg":"system email failed"`) || !strings.Contains(output, `"provider_status":422`) {
		t.Errorf("the failure is not logged:\n%s", output)
	}
	for _, secret := range []string{"reset-token-123", recipient.Email, "is not allowed"} {
		if strings.Contains(output, secret) {
			t.Errorf("the logs show %q:\n%s", secret, output)
		}
	}
	var failure string
	if err := db.From(client.Context()).QueryRowContext(client.Context(), "select error from failed_jobs").Scan(&failure); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(failure, recipient.Email) {
		t.Errorf("failed_jobs keeps the provider's message: %s", failure)
	}
}

func TestARecipientOutsideTheAllowlistIsNeverSentTo(t *testing.T) {
	logs := &logBuffer{}
	client, resend := sending(t, logs, map[string]string{
		"MAIL_RECIPIENT_ALLOWLIST": "owner@example.com, @resend.dev",
	})
	resend.Respond("api.resend.com/emails", httpclienttest.JSON(map[string]string{"id": "1"}))

	for _, address := range []string{recipient.Email, "owner@example.com", "delivered@resend.dev"} {
		if err := sender(client).SendAccountExists(client.Context(), models.User{ID: 1, Email: address}); err != nil {
			t.Fatal(err)
		}
	}
	work(client)

	resend.AssertSentCount(2)
	resend.AssertNotSent(func(r *httpclienttest.Request) bool {
		return bytes.Contains(r.Body, []byte(recipient.Email))
	})
}

func TestTheApplicationRefusesToStartWithAnUnsafeMailSetup(t *testing.T) {
	for name, test := range map[string]struct {
		env  map[string]string
		want string
	}{
		"real email while developing": {
			env:  map[string]string{"APP_ENV": "local", "MAIL_MAILER": "resend"},
			want: "MAIL_ALLOW_REAL_DELIVERY",
		},
		"log mailer in production": {
			env:  map[string]string{"APP_ENV": "production", "MAIL_MAILER": "log"},
			want: "MAIL_MAILER=resend",
		},
	} {
		t.Run(name, func(t *testing.T) {
			test.env["APP_KEY"] = crypt.GenerateKey(crypt.AES256CBC)
			options := bootstrap.Options()
			options.Env = config.NewEnv(test.env)
			options.Logger = slog.New(slog.DiscardHandler)

			app, err := laravel.New(options)
			if err == nil {
				_ = app.Close()
				t.Fatal("the application started")
			}
			if !strings.Contains(err.Error(), test.want) {
				t.Errorf("error = %v, want it to mention %s", err, test.want)
			}
		})
	}
}
