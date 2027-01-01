package models

import "time"

// WorkspaceInvitation is a person asked to join a workspace.
type WorkspaceInvitation struct {
	ID          int64  `json:"id"`
	WorkspaceID int64  `json:"workspace_id"`
	Email       string `json:"email"`
	Name        string `json:"name"`
	// Position is empty for an administrator, whose own follows from the role.
	Position         string  `json:"position"`
	Responsibilities *string `json:"responsibilities"`
	Role             Role    `json:"role"`
	InvitedByUserID  int64   `json:"invited_by_user_id"`
	// TokenHash is all that is kept of the link's token.
	TokenHash string `json:"-"`
	// DeliveryID is the provider's idempotency key, the same on every try.
	DeliveryID string     `json:"-"`
	ExpiresAt  time.Time  `json:"expires_at"`
	SentAt     *time.Time `json:"sent_at"`
	FailedAt   *time.Time `json:"failed_at"`
	AcceptedAt *time.Time `json:"accepted_at"`
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
}
