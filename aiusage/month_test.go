package aiusage

import (
	"testing"
	"time"
)

func TestHowCloseAMonthIsToItsCap(t *testing.T) {
	const dollar = 1_000_000
	for name, test := range map[string]struct {
		spent, cap    int64
		state         State
		percent, left int64
	}{
		"nothing used":          {0, 20 * dollar, Within, 0, 20 * dollar},
		"just below the notice": {16*dollar - 1, 20 * dollar, Within, 79, 4*dollar + 1},
		"at the notice":         {16 * dollar, 20 * dollar, Near, 80, 4 * dollar},
		"just below the cap":    {20*dollar - 1, 20 * dollar, Near, 99, 1},
		"at the cap":            {20 * dollar, 20 * dollar, Reached, 100, 0},
		"past the cap":          {23 * dollar, 20 * dollar, Reached, 100, 0},
		"no cap":                {500 * dollar, 0, Uncapped, 0, 0},
	} {
		t.Run(name, func(t *testing.T) {
			month := Month{Spent: test.spent, Cap: test.cap}
			if month.State() != test.state || month.Percent() != test.percent || month.Left() != test.left {
				t.Errorf("state %s, percent %d, left %d", month.State(), month.Percent(), month.Left())
			}
		})
	}
}

func TestAMonthRenewsOnTheFirstOfTheNext(t *testing.T) {
	december := Month{Start: time.Date(2026, time.December, 1, 0, 0, 0, 0, time.UTC)}
	if got := december.Renews().Format(time.DateOnly); got != "2027-01-01" {
		t.Errorf("renews on %s", got)
	}
}
