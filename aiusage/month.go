package aiusage

import (
	"context"
	"fmt"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
)

// State is how close a workspace is to what its month allows.
type State string

const (
	// Uncapped is a workspace that may use any amount.
	Uncapped State = "uncapped"
	Within   State = "within"
	// Near is a workspace that used [NearPercent] of its cap, or more.
	Near State = "near"
	// Reached is a workspace whose calls are refused until the month ends.
	Reached State = "reached"
)

// NearPercent is the share of the cap from which a workspace is warned.
const NearPercent = 80

// Month is what a workspace used in the current month, in UTC, which is the one
// its cap counts. Costs are in millionths of a dollar.
type Month struct {
	Start time.Time
	Spent int64
	// Cap is 0 when there is none.
	Cap int64
	// Unpriced counts the calls that used something at a cost nobody knows. They
	// are not in Spent, and the cap does not see them.
	Unpriced int64
}

// Month returns what the workspace used. The cap and the screen read this alone,
// so they cannot disagree.
func (l *Ledger) Month(ctx context.Context, workspaceID int64) (Month, error) {
	now := date.Now(ctx).UTC()
	month := Month{Start: time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC), Cap: l.cap}
	sum, err := db.SelectOne[struct {
		Spent    int64
		Unpriced int64
	}](ctx, `select coalesce(sum(cost_micros), 0)::bigint as spent,
			count(*) filter (
				where cost_micros is null and (input_tokens > 0 or output_tokens > 0 or audio_ms > 0)
			) as unpriced
		from ai_usage where workspace_id = ? and created_at >= ?`, workspaceID, month.Start)
	if err != nil {
		return Month{}, fmt.Errorf("sum the workspace's ai cost: %w", err)
	}
	month.Spent, month.Unpriced = sum.Spent, sum.Unpriced

	return month, nil
}

// State says how close the month is to its cap.
func (m Month) State() State {
	switch {
	case m.Cap == 0:
		return Uncapped
	case m.Spent >= m.Cap:
		return Reached
	case m.Spent*100 >= m.Cap*NearPercent:
		return Near
	default:
		return Within
	}
}

// Percent is the share of the cap that is used, rounded down and at most 100, so
// that it agrees with [Month.State]. It is 0 without a cap.
func (m Month) Percent() int64 {
	if m.Cap == 0 {
		return 0
	}

	return min(100, m.Spent*100/m.Cap)
}

// Left is what may still be used. It is 0 once the cap is reached or passed.
func (m Month) Left() int64 { return max(0, m.Cap-m.Spent) }

// Renews is the day the next month begins.
func (m Month) Renews() time.Time { return m.Start.AddDate(0, 1, 0) }
