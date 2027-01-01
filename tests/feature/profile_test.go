package feature_test

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/binary"
	"image"
	"image/jpeg"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/accounts"
	"app/audit"
	"app/database/factories"
	"app/models"
	"app/photos"
	"app/tests"
)

const tooFewLetters = "Use pelo menos 2 letras."

// jpegOf is a JPEG of the given size.
func jpegOf(t *testing.T, width, height int) []byte {
	t.Helper()

	var encoded bytes.Buffer
	if err := jpeg.Encode(&encoded, image.NewRGBA(image.Rect(0, 0, width, height)), nil); err != nil {
		t.Fatal(err)
	}

	return encoded.Bytes()
}

func dataURL(mime string, data []byte) string {
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data)
}

func photo(t *testing.T) string {
	t.Helper()

	return dataURL("image/jpeg", jpegOf(t, 256, 256))
}

// profile is what the account screen sends, with changes applied.
func profile(changes ...map[string]any) map[string]any {
	all := map[string]any{"name": "Ana Souza", "avatar_color": nil}
	for _, change := range changes {
		for field, value := range change {
			all[field] = value
		}
	}

	return all
}

func files(t *testing.T, client *laraveltest.Client) []string {
	t.Helper()

	return filesUnder(t, client, "users")
}

func filesUnder(t *testing.T, client *laraveltest.Client, directory string) []string {
	t.Helper()

	var found []string
	for path, err := range client.Disk("local").AllFiles(client.Context(), directory) {
		if err != nil {
			t.Fatal(err)
		}
		found = append(found, path)
	}
	slices.Sort(found)

	return found
}

// signedIn is a member of a workspace of their own, with a disk of the test's.
func signedIn(t *testing.T) (*laraveltest.Client, models.User, models.Workspace) {
	t.Helper()

	client := tests.New(t, laraveltest.FakeDisk())
	user, workspace := member(t, client, models.RoleOwner)

	return client.ActingAs(&user), user, workspace
}

// reload is a browser signed in as the account as it is saved now.
func reload(client *laraveltest.Client, userID int64) *laraveltest.Client {
	user := client.Find[models.User](userID)

	return client.NewBrowser().ActingAs(&user)
}

func TestAPersonsNameTakesTwoLettersWhereverItIsWritten(t *testing.T) {
	client := tests.New(t)
	setup := found(t, client)
	ctx := client.Context()
	invitation, err := model.Query[models.WorkspaceInvitation]().Where("workspace_id", "=", setup.id).First(ctx)
	if err != nil {
		t.Fatal(err)
	}
	pending := "/settings/team/invitations/" + strconv.FormatInt(invitation.ID, 10)
	link := token(t, setup.emails, "bia@example.com")

	for _, name := range []string{"B", "A1", "A.", "A ", "7 7", "🎉🎉", "A 🎉"} {
		// The routes of sign-up and acceptance allow only a few attempts a minute.
		client.Freeze().Travel(2 * time.Minute)
		owner := client.NewBrowser().ActingAs(&setup.owner)
		owner.PutJSON("/settings/account", profile(map[string]any{"name": name})).
			AssertInvalidMessage("name", tooFewLetters)
		owner.PutJSON(pending, map[string]any{"name": name, "role": "operator", "position": "Lead"}).
			AssertInvalidMessage("name", tooFewLetters)
		owner.PostJSON("/settings/team/invitations", map[string]any{
			"email": "caio@example.com", "name": name, "role": "operator", "position": "Lead",
		}).AssertInvalidMessage("name", tooFewLetters)
		client.NewBrowser().PostJSON("/invitation-acceptances", map[string]any{
			"token": link, "name": name, "password": secret, "password_confirmation": secret,
		}).AssertInvalidMessage("name", tooFewLetters)
		signUp := signUp("dora@example.com")
		signUp["name"] = name
		client.NewBrowser().PostJSON("/register", signUp).AssertInvalidMessage("name", tooFewLetters)
	}

	founder := account(t, client)
	client.NewBrowser().ActingAs(&founder).PostJSON("/onboarding", answers(map[string]any{
		"creation_key": anotherKey,
		"invitations":  []any{map[string]any{"email": "eva@example.com", "name": "E1", "role": "operator", "position": "Dev"}},
	})).AssertInvalidMessage("invitations.0.name", tooFewLetters)

	// Two letters are enough, whatever their alphabet, accents, or neighbors.
	for _, name := range []string{"Jô", "A B", "Ω7Σ", "Ed"} {
		client.NewBrowser().ActingAs(&setup.owner).PutJSON("/settings/account", profile(map[string]any{"name": name})).
			AssertNoContent()
	}
}

func TestTheDatabaseRefusesANameOfOneCharacter(t *testing.T) {
	client := tests.New(t)
	ctx := committing(t, client)

	for _, name := range []string{"A", "  A  "} {
		rejects(t, ctx, "users_name_check", func(ctx context.Context) error {
			return model.Create(ctx, &models.User{Name: name, Email: "one@example.com", Password: "x"})
		})
	}
	color := "#ABCDEF"
	rejects(t, ctx, "users_avatar_color_check", func(ctx context.Context) error {
		return model.Create(ctx, &models.User{
			Name: "Ana", Email: "color@example.com", Password: "x", AvatarColor: &color,
		})
	})
}

func TestAPersonPicksTheColorOfTheirAvatar(t *testing.T) {
	client, user, _ := signedIn(t)

	// Saving the name alone leaves the color to be chosen for them.
	client.PutJSON("/settings/account", profile()).AssertNoContent()
	if color := client.Find[models.User](user.ID).AvatarColor; color != nil {
		t.Errorf("color = %q, want none", *color)
	}

	// One of the ready ones, any other, and uppercase as some pickers write it.
	for sent, saved := range map[string]string{"#1d4ed8": "#1d4ed8", "#fdfdfd": "#fdfdfd", "#0A0B0C": "#0a0b0c"} {
		client.PutJSON("/settings/account", profile(map[string]any{"avatar_color": sent})).AssertNoContent()
		client.AssertDatabaseHas("users", db.Values{"id": user.ID, "avatar_color": saved})
	}

	for _, bad := range []any{"red", "#fff", "#12345g", "#1234567", "1d4ed8", 12} {
		client.NewBrowser().ActingAs(&user).PutJSON("/settings/account", profile(map[string]any{"avatar_color": bad})).
			AssertInvalid("avatar_color")
	}

	// Nothing chosen keeps what was.
	client.PutJSON("/settings/account", profile(map[string]any{"avatar_color": "#123456"})).AssertNoContent()
	for _, nothing := range []any{nil, ""} {
		client.PutJSON("/settings/account", profile(map[string]any{"avatar_color": nothing})).AssertNoContent()
		client.AssertDatabaseHas("users", db.Values{"id": user.ID, "avatar_color": "#123456"})
	}

	res := page(reload(client, user.ID), "/settings/account")
	res.AssertProp("account.avatarColor", "#123456").AssertProp("account.avatarUrl", nil)
	res.AssertProp("auth.user.avatarColor", "#123456")
}

func TestAPhotoIsStoredUnderThePersonAndReplacesTheOneBefore(t *testing.T) {
	client, user, _ := signedIn(t)
	prefix := "users/" + strconv.FormatInt(user.ID, 10) + "/avatar/"

	// A comment in the file, which the server's own encoding leaves behind.
	source := jpegOf(t, 256, 256)
	comment := []byte("where the picture was taken")
	segment := binary.BigEndian.AppendUint16([]byte{0xff, 0xfe}, uint16(len(comment)+2))
	marked := slices.Concat(source[:2], segment, comment, source[2:])

	client.PutJSON("/settings/account", profile(map[string]any{"photo": dataURL("image/jpeg", marked)})).
		AssertNoContent()
	stored := files(t, client)
	if len(stored) != 1 || !strings.HasPrefix(stored[0], prefix) || !strings.HasSuffix(stored[0], ".jpg") {
		t.Fatalf("files = %v, want one under %s", stored, prefix)
	}
	first := stored[0]
	data, err := client.Disk("local").Get(client.Context(), first)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(data, comment) {
		t.Error("the stored photo carries what the file did")
	}
	if config, err := jpeg.DecodeConfig(bytes.NewReader(data)); err != nil || config.Width != 256 || config.Height != 256 {
		t.Errorf("stored = %+v, %v, want a JPEG of 256", config, err)
	}
	client.AssertDatabaseHas("audit_events", db.Values{"action": audit.AccountUpdated, "actor_user_id": user.ID})
	address := *client.Find[models.User](user.ID).AvatarURL()

	// Left out, the photo stays.
	client.PutJSON("/settings/account", profile(map[string]any{"name": "Ana S."})).AssertNoContent()
	if kept := files(t, client); !slices.Equal(kept, []string{first}) {
		t.Fatalf("files = %v, want %s kept", kept, first)
	}

	client.PutJSON("/settings/account", profile(map[string]any{"photo": photo(t)})).AssertNoContent()
	client.Disk("local").AssertMissing(first)
	stored = files(t, client)
	if len(stored) != 1 || stored[0] == first {
		t.Fatalf("files = %v, want the new one alone", stored)
	}
	changed := *client.Find[models.User](user.ID).AvatarURL()
	if changed == address {
		t.Error("the address did not change with the photo")
	}
	res := page(reload(client, user.ID), "/settings/account").AssertProp("account.avatarUrl", changed)
	res.AssertProp("auth.user.avatarUrl", changed).AssertDontSee(prefix).AssertDontSee("avatar_path")

	client.PutJSON("/settings/account", profile(map[string]any{"photo": nil})).AssertNoContent()
	client.Disk("local").AssertMissing(stored[0])
	if user := client.Find[models.User](user.ID); user.AvatarPath != nil || user.AvatarURL() != nil {
		t.Errorf("path = %v, want none", user.AvatarPath)
	}
}

func TestAPhotoIsAcceptedByWhatItContains(t *testing.T) {
	client, user, _ := signedIn(t)
	whole := jpegOf(t, 256, 256)
	padded := slices.Concat(whole, make([]byte, photos.MaxBytes))

	for name, bad := range map[string]string{
		"a PNG that says JPEG": "data:image/jpeg;base64," + strings.TrimPrefix(drawing(t, 16), "data:image/png;base64,"),
		"another type":         dataURL("image/png", whole),
		"text":                 dataURL("image/jpeg", []byte("<svg onload=alert(1)/>")),
		"not base64":           "data:image/jpeg;base64,???",
		"an address":           "https://example.com/photo.jpg",
		"too wide":             dataURL("image/jpeg", jpegOf(t, photos.MaxSide+1, 16)),
		"too tall":             dataURL("image/jpeg", jpegOf(t, 16, photos.MaxSide+1)),
		"cut short":            dataURL("image/jpeg", whole[:len(whole)/2]),
		"too many bytes":       dataURL("image/jpeg", padded),
	} {
		res := client.NewBrowser().ActingAs(&user).
			PutJSON("/settings/account", profile(map[string]any{"photo": bad}))
		if res.AssertInvalid("photo"); t.Failed() {
			t.Fatalf("accepted %s", name)
		}
	}

	// Past the route's own limit, the body is not even read.
	client.NewBrowser().ActingAs(&user).
		PutJSON("/settings/account", profile(map[string]any{"photo": strings.Repeat("a", 300<<10)})).
		AssertStatus(http.StatusRequestEntityTooLarge)

	if stored := files(t, client); len(stored) != 0 {
		t.Errorf("files = %v, want none", stored)
	}
	client.AssertDatabaseHas("users", db.Values{"id": user.ID, "avatar_path": nil})

	// The limits leave room for the hardest picture a browser may send.
	var noise bytes.Buffer
	noisy := image.NewRGBA(image.Rect(0, 0, 256, 256))
	for i := range noisy.Pix {
		noisy.Pix[i] = byte(i * 2654435761 >> 13)
	}
	if err := jpeg.Encode(&noise, noisy, &jpeg.Options{Quality: 100}); err != nil {
		t.Fatal(err)
	}
	client.NewBrowser().ActingAs(&user).
		PutJSON("/settings/account", profile(map[string]any{"photo": dataURL("image/jpeg", noise.Bytes())})).
		AssertNoContent()
}

func TestAProfileThatCannotBeSavedLeavesNoFileBehind(t *testing.T) {
	client, user, _ := signedIn(t)
	ctx := client.Context()
	client.PutJSON("/settings/account", profile(map[string]any{"photo": photo(t)})).AssertNoContent()
	before := files(t, client)

	// The database refuses the name, after the new file was written.
	refused := accounts.Profile{Name: "A", Photo: photos.Change{New: jpegOf(t, 8, 8)}}
	if err := accounts.UpdateProfile(ctx, user.ID, refused, audit.Origin{}); err == nil {
		t.Fatal("the database accepted a name of one character")
	}

	if after := files(t, client); !slices.Equal(after, before) {
		t.Errorf("files = %v, want %v as before", after, before)
	}
}

func TestAPhotoIsSeenByItsOwnerAndTheirColleagues(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	ana, studio := member(t, client, models.RoleOwner)
	bia, _ := member(t, client, models.RoleOperator, studio)
	caio, shop := member(t, client, models.RoleOwner)
	asBia := client.NewBrowser().ActingAs(&bia)
	asBia.PutJSON("/settings/account", profile(map[string]any{"photo": photo(t)})).AssertNoContent()
	address := *client.Find[models.User](bia.ID).AvatarURL()
	get := func(browser *laraveltest.Client) string {
		t.Helper()
		res := browser.WithoutRedirects().Get(address)

		return res.Header.Get("Location")
	}
	sees := func(viewer *models.User) {
		t.Helper()
		browser := client.NewBrowser().ActingAs(viewer)
		location := get(browser)
		if !strings.Contains(location, "signature=") {
			t.Fatalf("location = %q, want a signed address", location)
		}
		res := browser.Get(location).AssertOK()
		if got := res.Header.Get("Content-Type"); got != "image/jpeg" {
			t.Errorf("Content-Type = %q", got)
		}
		redirect := browser.WithoutRedirects().Get(address).AssertFound()
		if got := redirect.Header.Get("Cache-Control"); got != "private, no-store" {
			t.Errorf("Cache-Control = %q", got)
		}
	}
	cannotSee := func(viewer *models.User) {
		t.Helper()
		client.NewBrowser().ActingAs(viewer).Get(address).AssertNotFound()
	}

	// Her own, and a colleague's in the workspace in use.
	sees(&bia)
	sees(&ana)
	// Someone of another workspace.
	cannotSee(&caio)

	// A visitor is sent to sign in, as on every page that needs one.
	visitor := client.NewBrowser().WithoutRedirects().Get(address).AssertFound()
	if got := visitor.Header.Get("Location"); !strings.HasSuffix(got, "/login") {
		t.Errorf("location = %q, want the login", got)
	}

	// A shared workspace counts only while it is the one in use.
	join(t, client, caio, models.RoleOperator, client.Create(factories.Workspace))
	join(t, client, bia, models.RoleOperator, shop)
	asCaio := client.NewBrowser().ActingAs(&caio)
	if get(asCaio) == "" {
		t.Error("a colleague in the workspace in use cannot see the photo")
	}
	elsewhere := client.Create(factories.Workspace)
	join(t, client, caio, models.RoleOperator, elsewhere)
	enter(asCaio, elsewhere.ID).AssertNoContent()
	asCaio.Get(address).AssertNotFound()

	// Removed from the team, gone from the next request on.
	asAna := client.NewBrowser().ActingAs(&ana)
	if get(asAna) == "" {
		t.Fatal("the owner cannot see a member's photo")
	}
	asAna.DeleteJSON(place(t, client, studio, bia)).AssertNoContent()
	asAna.Get(address).AssertNotFound()

	// No photo, and no such person, answer alike.
	asAna.Get("/avatars/" + strconv.FormatInt(ana.ID, 10)).AssertNotFound()
	asAna.Get("/avatars/999999").AssertNotFound()
	asAna.Get("/avatars/x").AssertNotFound()

	// Someone without a workspace still sees their own.
	loner := account(t, client)
	alone := client.NewBrowser().ActingAs(&loner)
	if err := accounts.UpdateProfile(client.Context(), loner.ID, accounts.Profile{
		Name: loner.Name, Photo: photos.Change{New: jpegOf(t, 8, 8)},
	}, audit.Origin{}); err != nil {
		t.Fatal(err)
	}
	alone.WithoutRedirects().Get(*client.Find[models.User](loner.ID).AvatarURL()).AssertFound()
}

func TestTheTeamShowsEachMembersAvatar(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	ana, studio := member(t, client, models.RoleOwner)
	bia, _ := member(t, client, models.RoleOperator, studio)
	client.NewBrowser().ActingAs(&bia).PutJSON("/settings/account", profile(map[string]any{
		"avatar_color": "#047857", "photo": photo(t),
	})).AssertNoContent()

	asAna := client.ActingAs(&ana)
	res := page(asAna, "/settings/team").AssertInertia("Settings/Team")
	res.AssertProp("team.members.1.avatarColor", "#047857")
	res.AssertProp("team.members.1.avatarUrl", *client.Find[models.User](bia.ID).AvatarURL())
	res.AssertDontSee("users/")
}
