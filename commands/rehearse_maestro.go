package commands

import (
	"context"
	"flag"
	"fmt"
	"strings"
	"time"

	"go.laravel.com/console"

	"app/rehearsal"
	"app/services"
)

// RehearseMaestro plays meetings with the provider of the environment and prints
// them, for who is tuning the prompt.
type RehearseMaestro struct {
	workspace int64
	only      string
}

func (*RehearseMaestro) Name() string { return "maestro:rehearse" }
func (*RehearseMaestro) Description() string {
	return "Play whole meetings with the real AI provider and print the turns and the cost"
}

func (r *RehearseMaestro) Flags(flags *flag.FlagSet) {
	names := make([]string, len(rehearsal.Cases))
	for i, play := range rehearsal.Cases {
		names[i] = play.Name
	}
	flags.Int64Var(&r.workspace, "workspace", 0, "Use the team and the maestro of this workspace `id`")
	flags.StringVar(&r.only, "case", "", "Play only this `case`: "+strings.Join(names, ", "))
}

func (r *RehearseMaestro) Run(ctx context.Context, c *console.Console) error {
	played := false
	for _, play := range rehearsal.Cases {
		if r.only != "" && play.Name != r.only {
			continue
		}
		played = true
		result, err := rehearsal.Play(ctx, services.From(ctx).Meetings, r.workspace, play)
		if err != nil {
			return err
		}
		print(c, result)
	}
	if !played {
		return fmt.Errorf("there is no case %q", r.only)
	}

	return nil
}

func print(c *console.Console, result rehearsal.Result) {
	c.Linef("== %s ==\n%s\n", result.Case.Name, result.Case.Goal)
	for i, exchange := range result.Exchanges {
		turn := exchange.Turn
		c.Linef("%d. [%s] %s\n   %s", i+1, turn.Kind, turn.Speech, turn.Question)
		for _, option := range turn.Options {
			c.Linef("   - %s: %s", option.Label, option.Consequence)
		}
		if exchange.Answer != "" {
			c.Linef("   > %s", exchange.Answer)
		}
	}
	for _, fact := range result.Last.Facts {
		c.Linef("   * %s (%s)", fact.Text, fact.State)
	}
	for _, stage := range result.Last.Stages {
		c.Linef("   # %s: %d", stage.Name, stage.Days)
	}
	if plan := result.Last.Plan; plan != nil {
		c.Linef("   = plan from %s to %s, for %s", plan.Start, plan.End, plan.Deadline)
		if plan.Late != nil {
			c.Linef("   = it does not fit: %d ways out", len(plan.Late.Shortage.Ways))
		}
		names := map[int64]string{}
		for _, person := range plan.People {
			names[person.ID] = person.Name
		}
		for _, task := range plan.Tasks {
			c.Linef("   = %s to %s  %s (%s)", task.Start, task.End, task.Title, names[task.Person])
		}
	}
	if result.Last.Failure != "" {
		c.Linef("   ! the meeting stopped: %s", result.Last.Failure)
	}
	c.Linef("%d calls, %d refused, US$ %.4f, %s", result.Calls, result.Refused, float64(result.CostMicros)/1e6,
		result.Took.Round(time.Second))
	if result.Unpriced > 0 {
		c.Linef("%d calls have no known price: set AI_PRICES", result.Unpriced)
	}
	c.NewLine()
}
