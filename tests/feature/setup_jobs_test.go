package feature_test

import (
	"sync"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/httpclienttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/storage"

	"app/invitations"
	"app/maestros"
	"app/models"
)

const resendAPI = "api.resend.com/emails"

var delivered = httpclienttest.JSON(map[string]string{"id": "1"})

// queued saves the onboarding and leaves its slow work on the database queue.
func queued(t *testing.T, client *laraveltest.Client, changes ...map[string]any) founded {
	t.Helper()

	owner := account(t, client)
	signedIn := client.ActingAs(&owner)
	signedIn.PostJSON("/onboarding", answers(changes...)).AssertNoContent()
	membership, err := model.Query[models.WorkspaceMember]().Where("user_id", "=", owner.ID).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return founded{client: signedIn, owner: owner, id: membership.WorkspaceID}
}

func invitationOf(t *testing.T, setup founded) models.WorkspaceInvitation {
	t.Helper()

	invitation, err := model.Query[models.WorkspaceInvitation]().
		Where("workspace_id", "=", setup.id).First(setup.client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return invitation
}

func TestAnInvitationTheProviderRefusesIsReportedToTheOwner(t *testing.T) {
	client, resend := sending(t, &logBuffer{}, nil)
	setup := queued(t, client)
	resend.Respond(resendAPI, httpclienttest.Status(422))

	setup.client.Get("/onboarding/ready").AssertProp("setup.invitations.sent", 0)
	work(client)

	resend.AssertSentCount(1)
	res := setup.client.Get("/onboarding/ready")
	res.AssertProp("setup.invitations.failed.0", "bia@example.com")
	setup.client.Get("/settings/team").AssertProp("team.invitations.0.status", "failed")
}

func TestAnInvitationIsRetriedAndSentOnce(t *testing.T) {
	client, resend := sending(t, &logBuffer{}, nil)
	client.Freeze()
	setup := queued(t, client)
	resend.Respond(resendAPI, httpclienttest.NewSequence(httpclienttest.Status(500), delivered))

	work(client)
	client.Travel(time.Minute)
	work(client)

	resend.AssertSentCount(2)
	first, second := resend.Sent()[0], resend.Sent()[1]
	key := first.Header.Get("Idempotency-Key")
	if key == "" || key != second.Header.Get("Idempotency-Key") {
		t.Errorf("idempotency keys = %q and %q, want one key", key, second.Header.Get("Idempotency-Key"))
	}
	invitation := invitationOf(t, setup)
	if invitation.SentAt == nil || invitation.FailedAt != nil {
		t.Fatalf("invitation = %+v, want it sent", invitation)
	}

	// A second run of the same job finds it sent and leaves it alone.
	again := invitations.Send{WorkspaceID: setup.id, InvitationID: invitation.ID}
	if err := again.Handle(client.Context()); err != nil {
		t.Fatal(err)
	}
	resend.AssertSentCount(2)
}

func TestAnInvitationRevokedWhileQueuedIsNeverSent(t *testing.T) {
	client, resend := sending(t, &logBuffer{}, nil)
	setup := queued(t, client)
	invitation := invitationOf(t, setup)
	if _, err := model.Query[models.WorkspaceInvitation]().Where("id", "=", invitation.ID).Delete(client.Context()); err != nil {
		t.Fatal(err)
	}

	work(client)

	resend.AssertSentCount(0)
}

// ownDrawing is an onboarding with a drawing of its own, waiting on the queue.
func ownDrawing(t *testing.T) founded {
	t.Helper()

	client, _ := sending(t, &logBuffer{}, nil, laraveltest.FakeDisk())

	return queued(t, client, map[string]any{
		"shape": "own", "skin_color": "#aabbcc", "drawing": drawing(t, 16),
		"eyes": map[string]any{"x": 1, "y": 2, "scale": 1, "spread": 0}, "invitations": []any{},
	})
}

func maestroOf(t *testing.T, setup founded) models.Maestro {
	t.Helper()

	maestro, err := maestros.Find(setup.client.Context(), setup.id)
	if err != nil {
		t.Fatal(err)
	}

	return maestro
}

func processDrawing(client *laraveltest.Client) {
	client.Command("queue:work --stop-when-empty --queue=default").AssertSuccessful()
}

func TestAStagedDrawingIsStoredByTheQueueOnce(t *testing.T) {
	setup := ownDrawing(t)
	ctx := setup.client.Context()
	staged := *maestroOf(t, setup).StagedDrawingPath
	setup.client.Get("/onboarding/ready").AssertProp("setup.drawing", "pending").AssertProp("maestro.drawingPending", true)

	processDrawing(setup.client)

	stored := maestroOf(t, setup)
	if stored.DrawingPath == nil || stored.StagedDrawingPath != nil {
		t.Fatalf("maestro = %+v, want a stored drawing", stored)
	}
	setup.client.Get("/onboarding/ready").AssertProp("setup.drawing", "stored").
		AssertProp("maestro.drawingPending", false)

	// Run again, it finds another drawing in place and changes nothing.
	if err := (maestros.StoreDrawing{WorkspaceID: setup.id, Staged: staged}).Handle(ctx); err != nil {
		t.Fatal(err)
	}
	if again := maestroOf(t, setup); *again.DrawingPath != *stored.DrawingPath {
		t.Errorf("path = %q, want %q", *again.DrawingPath, *stored.DrawingPath)
	}
}

func TestADrawingThatCannotBeReadIsReportedAsFailed(t *testing.T) {
	setup := ownDrawing(t)
	staged := *maestroOf(t, setup).StagedDrawingPath
	if err := storage.Put(setup.client.Context(), staged, []byte("not an image")); err != nil {
		t.Fatal(err)
	}

	processDrawing(setup.client)

	maestro := maestroOf(t, setup)
	if maestro.DrawingFailedAt == nil || maestro.StagedDrawingPath != nil || maestro.DrawingPath != nil {
		t.Fatalf("maestro = %+v, want a failed drawing", maestro)
	}
	setup.client.Get("/onboarding/ready").AssertProp("setup.drawing", "failed")
	if exists, err := storage.Exists(setup.client.Context(), staged); err != nil || exists {
		t.Errorf("staged file exists = %t (%v), want it removed", exists, err)
	}
}

func TestTwoRequestsCannotSpendOneInvitationTwice(t *testing.T) {
	client, resend := sending(t, &logBuffer{}, nil)
	setup := queued(t, client)
	resend.Respond(resendAPI, delivered)
	work(client)
	resend.AssertSentCount(1)
	link := invitationLink.FindSubmatch(resend.Sent()[0].Body)
	if link == nil {
		t.Fatal("the invitation has no link")
	}
	chosen := map[string]any{"token": string(link[1]), "name": "Bia", "password": secret, "password_confirmation": secret}
	guests := []*laraveltest.Client{client.NewBrowser(), client.NewBrowser()}

	var wait sync.WaitGroup
	for _, guest := range guests {
		wait.Add(1)
		go func() {
			defer wait.Done()
			guest.PostJSON("/invitation-acceptances", chosen)
		}()
	}
	wait.Wait()

	members, err := model.Query[models.WorkspaceMember]().Where("workspace_id", "=", setup.id).Count(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if members != 2 {
		t.Errorf("members = %d, want the owner and one guest", members)
	}
	setup.client.AssertDatabaseHas("workspace_members", db.Values{"workspace_id": setup.id, "role": "operator"})
}

// As after the key is rotated: no link is better than a broken one.
func TestAnInvitationWhoseLinkCannotBeOpenedIsNotSent(t *testing.T) {
	client, resend := sending(t, &logBuffer{}, nil)
	setup := queued(t, client)

	job := invitations.Send{WorkspaceID: setup.id, InvitationID: invitationOf(t, setup).ID, Link: "unreadable"}
	if err := job.Handle(client.Context()); err == nil {
		t.Fatal("the job should fail")
	}

	resend.AssertSentCount(0)
}
