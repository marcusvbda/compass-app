package feature_test

import (
	"log/slog"
	"net/http"
	"net/url"
	"path"
	"strings"
	"testing"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/laraveltest"
	"go.laravel.com/mailtest"
	"go.laravel.com/model"
	"go.laravel.com/web"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/models"
	"app/observability"
	"app/systemmail"
	"app/tests"
)

const secret = "correct horse battery"

func signUp(email string) map[string]any {
	return map[string]any{
		"name": "Ana Souza", "email": email,
		"password": secret, "password_confirmation": secret,
	}
}

func signIn(email, password string) map[string]any {
	return map[string]any{"email": email, "password": password}
}

// page asks for a screen as the running app does, which answers with the page
// object and needs no built bundle.
func page(client *laraveltest.Client, target string) *webtest.Response {
	return client.WithHeader("X-Inertia", "true").WithHeader("X-Inertia-Version", inertiaVersion()).Get(target)
}

// account creates a user with secret as password.
func account(t *testing.T, client *laraveltest.Client, states ...func(*models.User)) models.User {
	t.Helper()
	password, err := hash.Make(client.Context(), secret)
	if err != nil {
		t.Fatal(err)
	}
	states = append([]func(*models.User){func(u *models.User) { u.Password = password }}, states...)
	user := client.Create(factories.User, states...)

	return client.Find[models.User](user.ID)
}

func cookiesOf(res *webtest.Response) []*http.Cookie {
	return (&http.Response{Header: res.Header}).Cookies()
}

func unverified(u *models.User) { u.EmailVerifiedAt = nil }

// linkToken returns the token of the latest confirmation email.
func linkToken(t *testing.T, emails *mailtest.Fake) string {
	t.Helper()
	queued := emails.Queued[systemmail.VerificationEmail]()
	if len(queued) == 0 {
		t.Fatal("no confirmation email was queued")
	}

	return path.Base(queued[len(queued)-1].Mailable.URL)
}

// count returns the audit rows of one action for the account with email. The
// concurrency test commits rows, so counting every row would not be reliable.
func count(t *testing.T, client *laraveltest.Client, action, email string) int {
	t.Helper()
	user, err := model.Query[models.User]().Where("email", "=", email).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	n, err := model.Query[models.AuditEvent]().
		Where("action", "=", action).
		Where("actor_user_id", "=", user.ID).
		Count(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return n
}

// fingerprint is what a visitor can compare between two answers.
func fingerprint(res *webtest.Response) string {
	headers := res.Header.Clone()
	for _, name := range []string{
		"Set-Cookie", "X-Request-Id", "Date", "Content-Security-Policy",
		"X-Ratelimit-Remaining",
	} {
		headers.Del(name)
	}
	var out strings.Builder
	_ = headers.Write(&out)

	return http.StatusText(res.Status) + "\n" + out.String() + res.Body
}

func TestSignUpCreatesAnUnconfirmedAccountWithoutASession(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)

	client.PostJSON("/register", signUp("  Ana@Example.com ")).AssertAccepted().AssertGuest()

	client.AssertDatabaseHas("users", db.Values{"email": "ana@example.com", "email_verified_at": nil})
	emails.AssertQueuedTimes[systemmail.VerificationEmail](1)
	if n := count(t, client, "account.registered", "ana@example.com"); n != 1 {
		t.Errorf("audit rows = %d, want 1", n)
	}

	token := linkToken(t, emails)
	client.AssertDatabaseMissing("email_verification_tokens", db.Values{"token_hash": token})
	client.WithoutRedirects().Get("/").AssertRedirectToRoute("login")
}

func TestSignUpAnswersTheSameForEveryKindOfAddress(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	confirmed := account(t, client)
	pending := account(t, client, unverified)

	fresh := client.NewBrowser().PostJSON("/register", signUp("new@example.com")).AssertAccepted()
	for _, email := range []string{confirmed.Email, pending.Email} {
		got := client.NewBrowser().PostJSON("/register", signUp(email)).AssertAccepted()
		if fingerprint(got) != fingerprint(fresh) {
			t.Errorf("answer for %s differs:\n%s\nfrom a new address:\n%s", email, fingerprint(got), fingerprint(fresh))
		}
	}

	emails.AssertQueuedTimes[systemmail.AccountExistsEmail](1)
	emails.AssertQueuedTimes[systemmail.VerificationEmail](2)
	for _, before := range []models.User{confirmed, pending} {
		after := client.Find[models.User](before.ID)
		if after.Password != before.Password || after.Name != before.Name {
			t.Errorf("signing up again changed %s", before.Email)
		}
	}
	client.AssertDatabaseCount("users", 3)
}

func TestSignUpRejectsBadInputInPortuguese(t *testing.T) {
	client := tests.New(t)
	client.Freeze()

	for name, test := range map[string]struct {
		change         func(map[string]any)
		field, message string
	}{
		"no name":   {func(m map[string]any) { m["name"] = " " }, "name", "O campo nome é obrigatório."},
		"long name": {func(m map[string]any) { m["name"] = strings.Repeat("a", 121) }, "name", "O campo nome não pode ter mais de 120 caracteres."},
		"bad email": {func(m map[string]any) { m["email"] = "ana" }, "email", "O campo e-mail deve ser um e-mail válido."},
		"short password": {func(m map[string]any) {
			m["password"], m["password_confirmation"] = "123456789", "123456789"
		}, "password", "O campo senha deve ter pelo menos 10 caracteres."},
		"password past 72 bytes": {func(m map[string]any) {
			m["password"], m["password_confirmation"] = strings.Repeat("é", 37), strings.Repeat("é", 37)
		}, "password", "O campo senha não pode ter mais de 72 bytes."},
		"mismatch": {func(m map[string]any) { m["password_confirmation"] = "something else" }, "password", "A confirmação do campo senha não confere."},
	} {
		t.Run(name, func(t *testing.T) {
			client.Travel(time.Minute)
			input := signUp("ana@example.com")
			test.change(input)
			client.PostJSON("/register", input).AssertUnprocessable().AssertInvalidMessage(test.field, test.message)
		})
	}
	client.AssertDatabaseEmpty("users")
}

func TestTheConfirmationLinkWorksOnceAndOpeningItChangesNothing(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	client.PostJSON("/register", signUp("ana@example.com")).AssertAccepted()
	token := linkToken(t, emails)

	page(client, "/email/verify/"+token).
		AssertOK().
		AssertInertia("Auth/VerifyEmail").
		AssertProp("state", "valid").
		AssertHeader("Referrer-Policy", "no-referrer")
	client.AssertDatabaseHas("users", db.Values{"email": "ana@example.com", "email_verified_at": nil})

	client.PostJSON("/email/verify", map[string]any{"token": token}).
		AssertOK().AssertJSONPath("state", "confirmed").AssertGuest()
	client.AssertDatabaseMissing("users", db.Values{"email": "ana@example.com", "email_verified_at": nil})

	client.PostJSON("/email/verify", map[string]any{"token": token}).AssertJSONPath("state", "confirmed")
	page(client, "/email/verify/"+token).AssertProp("state", "confirmed").AssertPropMissing("token")
	if n := count(t, client, "account.email_confirmed", "ana@example.com"); n != 1 {
		t.Errorf("audit rows = %d, want 1", n)
	}
}

func TestExpiredReplacedAndUnknownLinksDoNotConfirm(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	client.Freeze()
	client.PostJSON("/register", signUp("ana@example.com")).AssertAccepted()
	first := linkToken(t, emails)

	client.Travel(time.Minute)
	client.PostJSON("/email/verification-notification", map[string]any{}).AssertAccepted()
	second := linkToken(t, emails)
	if first == second {
		t.Fatal("the link was not replaced")
	}

	for _, token := range []string{first, second + "0", "unknown"} {
		page(client, "/email/verify/"+token).AssertProp("state", "invalid").AssertPropMissing("token")
		client.PostJSON("/email/verify", map[string]any{"token": token}).AssertJSONPath("state", "invalid")
	}

	client.Travel(24 * time.Hour)
	page(client, "/email/verify/"+second).AssertProp("state", "expired")
	client.PostJSON("/email/verify", map[string]any{"token": second}).AssertJSONPath("state", "expired")
	client.AssertDatabaseHas("users", db.Values{"email": "ana@example.com", "email_verified_at": nil})
}

func TestTheServerEnforcesTheResendCooldown(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	client.Freeze()
	client.PostJSON("/register", signUp("ana@example.com")).AssertAccepted()
	page(client, "/email/verify").
		AssertInertia("Auth/VerifyNotice").
		AssertProp("email", "an••@example.com").
		AssertProp("retryAfter", 60)

	// The link is younger than the cooldown, so nothing is sent again.
	client.PostJSON("/email/verification-notification", map[string]any{}).
		AssertAccepted().AssertJSONPath("retry_after", 60)
	emails.AssertQueuedTimes[systemmail.VerificationEmail](1)

	client.PostJSON("/email/verification-notification", map[string]any{}).
		AssertTooManyRequests().AssertHeaderPresent("Retry-After")

	client.Travel(time.Minute)
	client.PostJSON("/email/verification-notification", map[string]any{}).AssertAccepted()
	emails.AssertQueuedTimes[systemmail.VerificationEmail](2)
}

func TestResendingSaysNothingAboutAnUnknownAddress(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	pending := account(t, client, unverified)

	send := func(email string) *webtest.Response {
		return client.NewBrowser().PostJSON("/email/verification-notification", map[string]any{"email": email})
	}
	known, unknown := send(pending.Email).AssertAccepted(), send("nobody@example.com").AssertAccepted()
	if fingerprint(known) != fingerprint(unknown) {
		t.Errorf("answers differ:\n%s\n%s", fingerprint(known), fingerprint(unknown))
	}
	emails.AssertQueuedTimes[systemmail.VerificationEmail](1)

	client.NewBrowser().PostJSON("/email/verification-notification", map[string]any{}).
		AssertUnprocessable().AssertInvalid("email")
}

func TestOnlyAConfirmedAccountSignsIn(t *testing.T) {
	client := tests.New(t)
	user := account(t, client)
	join(t, client, user, models.RoleOwner, client.Create(factories.Workspace))

	client.PostJSON("/login", signIn(strings.ToUpper(user.Email), secret)).
		AssertNoContent().AssertAuthenticatedAs(&user)
	client.Get("/").AssertOK().AssertInertia("Home").AssertProp("auth.user.name", user.Name)
	client.WithoutRedirects().Get("/continue").AssertRedirectToRoute("home")
	page(client, "/login").AssertRedirectToRoute("home")
	if n := count(t, client, "account.login", user.Email); n != 1 {
		t.Errorf("audit rows = %d, want 1", n)
	}
}

func TestSigningInRotatesTheSessionAndReturnsToTheIntendedPage(t *testing.T) {
	client := tests.New(t)
	user := account(t, client)

	before := client.WithoutRedirects().Get("/").AssertRedirectToRoute("login").Cookie("app_session")
	after := client.PostJSON("/login", signIn(user.Email, secret)).AssertNoContent().Cookie("app_session")
	if before == nil || after == nil || before.Value == after.Value {
		t.Error("signing in kept the session ID")
	}
	client.WithoutRedirects().Get("/continue").AssertRedirect("http://example.com/")
}

func TestAnUnconfirmedAccountGetsNoSession(t *testing.T) {
	client := tests.New(t)
	user := account(t, client, unverified)

	input := signIn(user.Email, secret)
	input["remember"] = true
	res := client.PostJSON("/login", input).
		AssertForbidden().
		AssertJSONPath("code", "email_unverified").
		AssertGuest()
	for _, cookie := range cookiesOf(res) {
		if strings.HasPrefix(cookie.Name, "remember") && cookie.Value != "" && cookie.MaxAge >= 0 {
			t.Errorf("a remember cookie was set: %s", cookie.Name)
		}
	}
	client.WithoutRedirects().Get("/").AssertRedirectToRoute("login")
	page(client, "/email/verify").AssertProp("email", user.Email[:2]+"••@"+strings.Split(user.Email, "@")[1])
	if n := count(t, client, "account.login_blocked_unverified", user.Email); n != 1 {
		t.Errorf("audit rows = %d, want 1", n)
	}
}

func TestAnUnknownAddressAndAWrongPasswordLookTheSame(t *testing.T) {
	client := tests.New(t)
	user := account(t, client)

	wrong := client.NewBrowser().PostJSON("/login", signIn(user.Email, "not the password")).
		AssertUnprocessable().AssertInvalidMessage("email", "E-mail ou senha incorretos.")
	unknown := client.NewBrowser().PostJSON("/login", signIn("nobody@example.com", "not the password")).
		AssertUnprocessable()
	if fingerprint(wrong) != fingerprint(unknown) {
		t.Errorf("answers differ:\n%s\n%s", fingerprint(wrong), fingerprint(unknown))
	}
}

func TestASessionOfAnUnconfirmedUserCannotOpenHomeAndDoesNotLoop(t *testing.T) {
	client := tests.New(t)
	user := account(t, client, unverified)
	client = client.ActingAs(&user)

	client.WithoutRedirects().Get("/").AssertRedirectToRoute("verification.notice")
	page(client, "/email/verify").AssertOK().AssertInertia("Auth/VerifyNotice")
}

func TestSigningOutEndsOnlyThisDevice(t *testing.T) {
	client := tests.New(t)
	user := account(t, client)
	join(t, client, user, models.RoleOwner, client.Create(factories.Workspace))
	other := client.NewBrowser()

	cookie := client.PostJSON("/login", signIn(user.Email, secret)).AssertNoContent().Cookie("app_session")
	other.PostJSON("/login", signIn(user.Email, secret)).AssertNoContent()

	client.PostJSON("/logout", map[string]any{}).AssertNoContent().AssertGuest()
	page(client, "/login").AssertSee(`"clearHistory":true`)
	client.NewBrowser().WithCookie("app_session", cookie.Value).WithoutRedirects().Get("/").AssertRedirectToRoute("login")
	other.Get("/").AssertOK()
	if n := count(t, client, "account.logout", user.Email); n != 1 {
		t.Errorf("audit rows = %d, want 1", n)
	}
}

func TestAPasswordResetEndsEverySessionAndSignsNobodyIn(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	user := account(t, client)
	signedIn := client.NewBrowser()
	input := signIn(user.Email, secret)
	input["remember"] = true
	remember := cookiesOf(signedIn.PostJSON("/login", input).AssertNoContent())

	client.PostJSON("/forgot-password", map[string]any{"email": user.Email}).AssertAccepted()
	queued := emails.Queued[systemmail.PasswordResetEmail]()
	if len(queued) != 1 {
		t.Fatalf("reset emails = %d, want 1", len(queued))
	}
	link, err := url.Parse(queued[0].Mailable.URL)
	if err != nil {
		t.Fatal(err)
	}
	token := path.Base(link.Path)

	page(client, link.RequestURI()).
		AssertOK().AssertInertia("Auth/ResetPassword").AssertProp("valid", true).
		AssertHeader("Referrer-Policy", "no-referrer")

	form := map[string]any{
		"token": token, "email": user.Email,
		"password": "a brand new password", "password_confirmation": "a brand new password",
	}
	client.PostJSON("/reset-password", form).AssertNoContent().AssertGuest()

	client.PostJSON("/reset-password", form).AssertUnprocessable().
		AssertInvalidMessage("email", "Este link de redefinição de senha não é válido.")
	page(client, link.RequestURI()).AssertProp("valid", false).AssertPropMissing("token")
	signedIn.WithoutRedirects().Get("/").AssertRedirectToRoute("login")
	stolen := client.NewBrowser()
	for _, cookie := range remember {
		if cookie.Name != "app_session" {
			stolen = stolen.WithCookie(cookie.Name, cookie.Value)
		}
	}
	stolen.WithoutRedirects().Get("/").AssertRedirectToRoute("login")
	client.NewBrowser().PostJSON("/login", signIn(user.Email, secret)).AssertUnprocessable()
	client.NewBrowser().PostJSON("/login", signIn(user.Email, "a brand new password")).AssertNoContent()
	if n := count(t, client, "account.password_reset", user.Email); n != 1 {
		t.Errorf("audit rows = %d, want 1", n)
	}
}

func TestAResetDropsThePendingConfirmationAndLeavesTheAccountUnconfirmed(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	client.PostJSON("/register", signUp("ana@example.com")).AssertAccepted()
	client.PostJSON("/forgot-password", map[string]any{"email": "ana@example.com"}).AssertAccepted()
	link, err := url.Parse(emails.Queued[systemmail.PasswordResetEmail]()[0].Mailable.URL)
	if err != nil {
		t.Fatal(err)
	}

	client.PostJSON("/reset-password", map[string]any{
		"token": path.Base(link.Path), "email": "ana@example.com",
		"password": "a brand new password", "password_confirmation": "a brand new password",
	}).AssertNoContent()

	client.AssertDatabaseEmpty("email_verification_tokens")
	client.AssertDatabaseHas("users", db.Values{"email": "ana@example.com", "email_verified_at": nil})
}

func TestAskingForAResetLinkSaysNothingAboutAnUnknownAddress(t *testing.T) {
	client := tests.New(t)
	emails := mailtest.New(client)
	user := account(t, client)

	known := client.NewBrowser().PostJSON("/forgot-password", map[string]any{"email": user.Email}).AssertAccepted()
	unknown := client.NewBrowser().PostJSON("/forgot-password", map[string]any{"email": "nobody@example.com"}).AssertAccepted()
	if fingerprint(known) != fingerprint(unknown) {
		t.Errorf("answers differ:\n%s\n%s", fingerprint(known), fingerprint(unknown))
	}
	emails.AssertQueuedTimes[systemmail.PasswordResetEmail](1)
}

func TestEveryLimitBlocksAndRecovers(t *testing.T) {
	for name, test := range map[string]struct {
		allowed int
		path    string
		body    func(i int) map[string]any
		wait    time.Duration
	}{
		"sign-in by network": {20, "/login", func(i int) map[string]any {
			return signIn(string(rune('a'+i))+"@example.com", "x")
		}, time.Minute},
		"sign-in by address": {5, "/login", func(int) map[string]any { return signIn("a@example.com", "x") }, time.Minute},
		"sign-up by network": {5, "/register", func(i int) map[string]any {
			return signUp(string(rune('a'+i)) + "@example.com")
		}, time.Minute},
		"sign-up by address": {3, "/register", func(int) map[string]any { return signUp("a@example.com") }, time.Hour},
		"reset link by address": {1, "/forgot-password", func(int) map[string]any {
			return map[string]any{"email": "a@example.com"}
		}, time.Minute},
		"reset link by network": {10, "/forgot-password", func(i int) map[string]any {
			return map[string]any{"email": string(rune('a'+i)) + "@example.com"}
		}, time.Hour},
		"new password": {10, "/reset-password", func(int) map[string]any { return map[string]any{} }, time.Minute},
		"confirmation": {20, "/email/verify", func(int) map[string]any { return map[string]any{} }, time.Minute},
	} {
		t.Run(name, func(t *testing.T) {
			client := tests.New(t)
			client.Freeze()

			for i := range test.allowed {
				if res := client.PostJSON(test.path, test.body(i)); res.Status == http.StatusTooManyRequests {
					t.Fatalf("attempt %d was limited", i+1)
				}
			}
			client.PostJSON(test.path, test.body(test.allowed)).
				AssertTooManyRequests().AssertHeaderPresent("Retry-After")

			client.Travel(test.wait)
			res := client.PostJSON(test.path, test.body(test.allowed+1))
			if res.Status == http.StatusTooManyRequests {
				t.Errorf("still limited after %s", test.wait)
			}
		})
	}
}

func TestNoLogCarriesAPasswordATokenOrAnAddress(t *testing.T) {
	logs := &logBuffer{}
	logger := slog.New(web.LogHandler(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
	previous := slog.Default()
	t.Cleanup(func() { slog.SetDefault(previous) })
	client := tests.New(t, laraveltest.OptionFunc(func(_ testing.TB, options *laravel.Options) {
		options.Logger = logger
	}))
	// Lines of our own go where a running server would send them.
	slog.SetDefault(slog.New(observability.Redact(logger.Handler())))
	emails := mailtest.New(client)

	client.PostJSON("/register", signUp("ana@example.com")).AssertAccepted()
	token := linkToken(t, emails)
	page(client, "/email/verify/"+token).AssertOK()
	client.PostJSON("/email/verify", map[string]any{"token": token}).AssertOK()
	res := client.PostJSON("/login", signIn("ana@example.com", secret)).AssertNoContent()
	client.PostJSON("/logout", map[string]any{}).AssertNoContent()
	page(client, "/reset-password/a-reset-token?email=ana@example.com").AssertOK()

	output := logs.String()
	for _, value := range []string{secret, token, "a-reset-token", "ana@example.com", res.Cookie("app_session").Value} {
		if strings.Contains(output, value) {
			t.Errorf("the logs show %q:\n%s", value, output)
		}
	}
	for _, want := range []string{`"route":"/email/verify/{token}"`, `"msg":"request handled"`, `"user_id"`} {
		if !strings.Contains(output, want) {
			t.Errorf("the request log is missing %s:\n%s", want, output)
		}
	}
}
