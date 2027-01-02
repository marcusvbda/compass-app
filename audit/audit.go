// Package audit appends to the trail of sensitive actions.
package audit

import (
	"context"
	"fmt"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

// Actions recorded by the application.
const (
	AccountRegistered             = "account.registered"
	AccountEmailConfirmed         = "account.email_confirmed"
	AccountLogin                  = "account.login"
	AccountLoginBlockedUnverified = "account.login_blocked_unverified"
	AccountPasswordReset          = "account.password_reset"
	AccountLogout                 = "account.logout"
	AccountUpdated                = "account.updated"
	AccountPasswordChanged        = "account.password_changed"
	WorkspaceCreated              = "workspace.created"
	WorkspaceUpdated              = "workspace.updated"
	InvitationCreated             = "invitation.created"
	InvitationUpdated             = "invitation.updated"
	InvitationRevoked             = "invitation.revoked"
	InvitationAccepted            = "invitation.accepted"
	MemberUpdated                 = "member.updated"
	MemberPromoted                = "member.promoted"
	MemberDemoted                 = "member.demoted"
	MemberRemoved                 = "member.removed"
	KanbanUpdated                 = "kanban.updated"
	// ProjectApproved has the project, and PlanRejected the meeting.
	ProjectApproved = "project.approved"
	PlanRejected    = "plan.rejected"
)

// Origin is where an action came from.
type Origin struct {
	IP        string
	RequestID string
}

// Event is one action to record. ActorUserID, SubjectUserID, and WorkspaceID
// are zero when there is none.
type Event struct {
	Action      string
	Result      models.AuditResult
	ActorUserID int64
	// SubjectUserID is whom the action was done to.
	SubjectUserID int64
	// RecordID is what it was done to, when that is not a person.
	RecordID    int64
	WorkspaceID int64
	Origin      Origin
}

// Record appends event. Pass a transaction's ctx to record with its writes.
func Record(ctx context.Context, event Event) error {
	row := models.AuditEvent{
		Action:        event.Action,
		Result:        event.Result,
		ActorUserID:   optional(event.ActorUserID),
		SubjectUserID: optional(event.SubjectUserID),
		RecordID:      optional(event.RecordID),
		WorkspaceID:   optional(event.WorkspaceID),
		IP:            optional(event.Origin.IP),
		RequestID:     optional(truncate(event.Origin.RequestID, 64)),
		CreatedAt:     date.Now(ctx),
	}
	if err := model.Create(ctx, &row); err != nil {
		return fmt.Errorf("record audit event %s: %w", event.Action, err)
	}

	return nil
}

func optional[T comparable](value T) *T {
	var zero T
	if value == zero {
		return nil
	}

	return &value
}

func truncate(value string, length int) string {
	if len(value) <= length {
		return value
	}

	return value[:length]
}

// OriginOf describes where a request came from.
func OriginOf(r *web.Request) Origin {
	return Origin{IP: r.IP(), RequestID: r.ID()}
}
