package models

import "time"

// AIResult is how a call to an AI provider ended.
type AIResult string

const (
	AISucceeded AIResult = "succeeded"
	// AIRejected is an answer that arrived and broke a rule of the domain.
	AIRejected AIResult = "rejected"
	// AIInvalid is an answer that did not have the structure asked for.
	AIInvalid  AIResult = "invalid"
	AITimedOut AIResult = "timed_out"
	AIFailed   AIResult = "failed"
)

// AIUsage is one call to an AI provider. It never holds what was sent or what
// came back.
type AIUsage struct {
	ID          int64  `json:"id"`
	WorkspaceID int64  `json:"workspace_id"`
	UserID      int64  `json:"user_id"`
	Work        string `json:"work"`
	Provider    string `json:"provider"`
	Model       string `json:"model"`
	Effort      string `json:"effort"`
	// PromptVersion is empty for a transcription, which has no prompt.
	PromptVersion string `json:"prompt_version"`
	// InputTokens includes the cached ones, and OutputTokens the reasoning.
	InputTokens      int64  `json:"input_tokens"`
	OutputTokens     int64  `json:"output_tokens"`
	CacheReadTokens  int64  `json:"cache_read_tokens"`
	CacheWriteTokens int64  `json:"cache_write_tokens"`
	ReasoningTokens  int64  `json:"reasoning_tokens"`
	AudioMS          *int64 `json:"audio_ms"`
	// CostMicros is in millionths of a dollar. Nil is unknown, which is not free.
	CostMicros *int64    `json:"cost_micros"`
	DurationMS int64     `json:"duration_ms"`
	Result     AIResult  `json:"result"`
	CreatedAt  time.Time `json:"created_at"`
}

// TableName implements [model.Tabler].
func (AIUsage) TableName() string { return "ai_usage" }
