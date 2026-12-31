package models

import "time"

// AuditResult is how an audited action ended.
type AuditResult string

const (
	AuditSuccess AuditResult = "success"
	AuditDenied  AuditResult = "denied"
	AuditFailure AuditResult = "failure"
)

// AuditEvent is one line of the append-only trail. It never holds an email
// address, a token, or a password.
type AuditEvent struct {
	ID          int64  `json:"id"`
	WorkspaceID *int64 `json:"workspace_id"`
	ActorUserID *int64 `json:"actor_user_id"`
	// SubjectUserID is whom the action was done to.
	SubjectUserID *int64      `json:"subject_user_id"`
	Action        string      `json:"action"`
	Result        AuditResult `json:"result"`
	IP            *string     `json:"-"`
	RequestID     *string     `json:"request_id"`
	CreatedAt     time.Time   `json:"created_at"`
}
