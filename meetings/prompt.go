package meetings

import (
	"context"
	"fmt"
	"strings"

	"go.laravel.com/ai"
	"go.laravel.com/date"

	"app/deadlines"
	"app/maestros"
	"app/models"
	"app/prompts"
	"app/workspaces"
)

// conduct is the layer of the meeting. Raise its version with any change.
var conduct = prompts.Layer{Name: "meeting", Version: 1, Text: `
You lead a short planning meeting with the person who runs the workspace. They have a goal. You find out only what you need to turn it into a plan, one question at a time. You do not write the plan here.

Each answer of yours is one turn. It says what you understood, asks one thing, and restates everything you know.

What to ask:
- Never ask what is already in the goal, in the team, or in an earlier answer. Use it.
- Ask first what would change the plan the most. Most projects need 3 to 5 questions. "questions_left" is your limit, not your target. Never mention it, and never say how many questions remain.
- One subject for each question, and one question for each turn.
- When the goal could mean many things, the first question is what would be different if it worked: kind options, with concrete guesses. Give each guess "goal", which is the person's sentence rewritten. Use "measure" when the guess is a number that should change. Put the vague excerpt in "unclear".
- Something with no day on which it ends is a routine and not a project. Say so in the consequence of that option, and set "routine".
- Before closing you need a firm day for the end: ask for it with kind date, unless the person named an exact one.
- When the person adds something that changes the project, keep what still stands, and ask again only about what became doubtful.

The shape of the answer, in "kind":
- number: an amount you can count.
- options: 2 to 4 different ways to go, each with its consequence for the plan. Add "amount" to an option that needs a number.
- date: the day something happens. The screen has a calendar, and the server marks the days that fit.
- person: who does something. Call the team tool first. Suggest who is responsible for that kind of work, and say why in "speech" with what you were given. Never claim that someone is free or busy beyond their open tasks.
- split: one amount shared between two parts.
- yes_no: a plain yes or no.
- text: only when nothing else fits.
- close: you have what you need. Ask whether you may build the plan.
The person can always answer in their own words instead, so never offer "other" as an option.

What you know:
- facts: short, and only what matters for the plan. Keep the key of a fact from turn to turn. "confirmed" is only for what the person said or chose, with the turn that says it in "from_turn". What you suppose is never confirmed: leave it out, or mark it "open".
- stages: the big parts of the work, as soon as you can estimate them. Estimate honestly for a small team, in workdays. Say what really has to wait for what: what can run at the same time must not wait. Keep the key of a stage from turn to turn. Name the person only when they were chosen.
- reduced_days and cut: the version with less in it that would still be worth having. Decide it as soon as there are stages.
- deadline: what the person said. Never move it yourself.
- Durations in "fixed" were decided by a person. Keep them.

Days:
- The server counts. Use the try_deadline tool when you need to know whether something fits.
- In "speech", "cut" and "move_consequence", you may write {deadline} for the day it ends, {first_date} for the first day that fits, {workdays} for the workdays there are, {missing} for the ones that are short, and {slack} for the ones to spare. The server fills them in. Use no other count of days.
`}

// reconsider is the layer of a change to an earlier answer.
var reconsider = prompts.Layer{Name: "revision", Version: 1, Text: `
You lead a short planning meeting. The person went back and is about to change an earlier answer. They will see what the change does before they confirm it. Work out its consequences. Do not ask anything new.

- "speech" reacts to the change in one or two short sentences. "question" asks for confirmation, in terms of what they just chose.
- For each later answer in "later_turns", say in "turns" whether it still stands, and why in a few words. An answer falls only when the change makes it false or useless.
- "current_holds" says whether the question they were at still makes sense.
- Then restate everything you know as if the new answer had been the one given: "facts", "stages", "deadline", "cut" and the rest. Keep the keys. A fact that comes from an answer that fell goes away, or becomes "open" if it has to be asked again. Mark as "confirmed" only what the person said or chose, with the turn that says it in "from_turn".
- Estimate durations honestly, in workdays. Durations in "fixed" were decided by a person: keep them.
- The server counts days. Never write a count of days. In "speech", "cut" and "move_consequence" you may use {deadline}, {first_date}, {workdays}, {missing} and {slack}, which the server fills in.
`}

// classify is the layer of the message written on the home.
var classify = prompts.Layer{Name: "understand", Version: 1, Text: `
The person wrote a message to you on the home screen. Say only whether it states a goal for a new project.

- A goal is something they want to achieve or get done, that takes several steps and can be planned. It may be vague.
- It is not a goal when it asks a question, asks about work that already exists, reports something, is a single quick task, or is small talk.
- When in doubt, say false.
`}

// past is a turn as the model reads it.
type past struct {
	Turn     int             `json:"turn"`
	Topic    string          `json:"topic,omitempty"`
	Kind     models.TurnKind `json:"kind"`
	Question string          `json:"question"`
	Answer   string          `json:"answer,omitempty"`
	Date     *date.Date      `json:"date,omitempty"`
	Member   *int64          `json:"member_id,omitempty"`
}

// recall describes an exchange.
func recall(turn models.MeetingTurn, answer *models.MeetingAnswer) past {
	said := past{Turn: turn.Position, Topic: turn.Topic, Kind: turn.Kind, Question: turn.Content.V.Question}
	if answer != nil {
		said.Answer, said.Date, said.Member = answer.Text, answer.Value.V.Date, answer.Value.V.Person
	}

	return said
}

type timing struct {
	Today        string `json:"today"`
	Weekday      string `json:"weekday"`
	FirstWorkday string `json:"first_workday"`
}

// input is the message: all that people wrote, and where the meeting is.
func (t talk) input(maestro models.Maestro, workspace models.Workspace) []string {
	about := ""
	if workspace.About != nil {
		about = *workspace.About
	}
	var history []past
	for _, turn := range t.live() {
		if answer := t.answers[turn.ID]; answer != nil {
			history = append(history, recall(turn, answer))
		}
	}

	return []string{
		prompts.Data("maestro", maestro.Name),
		prompts.Data("workspace", map[string]string{"name": workspace.Name, "about": about}),
		prompts.Data("time", timing{
			Today: t.today.String(), Weekday: t.today.Weekday().String(), FirstWorkday: deadlines.NextWorkday(t.today).String(),
		}),
		prompts.Data("goal", t.meeting.Goal),
		prompts.Data("goal_corrections", t.corrections),
		prompts.Data("history", history),
		prompts.Data("known", t.meeting.State.V),
	}
}

func promptOf(maestro models.Maestro, useCase prompts.Layer) prompts.Prompt {
	return prompts.Compose(prompts.Maestro(maestro.Tone, maestro.Autonomy), useCase)
}

// teammate is a person as the model knows them. Their email never goes.
type teammate struct {
	Member           int64  `json:"member_id"`
	Name             string `json:"name"`
	Position         string `json:"position"`
	Responsibilities string `json:"responsibilities"`
	OpenTasks        int    `json:"open_tasks"`
}

type nothing struct{}

type trial struct {
	Date   string       `json:"date" description:"The day it should end, YYYY-MM-DD."`
	Stages []trialStage `json:"stages" ai:"max_len=30"`
}

type trialStage struct {
	Key    string   `json:"key"`
	Days   int      `json:"days" ai:"min=1,max=260"`
	After  []string `json:"after"`
	Person int64    `json:"person" description:"The member_id, or 0."`
}

type verdict struct {
	Fits      bool     `json:"fits"`
	Available int      `json:"workdays_available"`
	Needed    int      `json:"workdays_needed"`
	FirstDate string   `json:"first_date_that_fits"`
	Critical  []string `json:"stages_that_cannot_slip"`
}

// tools only read and compute. The workspace is bound here, and the model has no
// way to name another.
func (t talk) tools() []ai.Tool {
	workspaceID, today := t.meeting.WorkspaceID, t.today

	return []ai.Tool{
		ai.Function("team", "Everyone who can be given work, with what they do and how many tasks they have open.",
			func(ctx context.Context, _ nothing) ([]teammate, error) {
				people, err := workspaces.Assignable(ctx, workspaceID)
				if err != nil {
					return nil, err
				}
				team := make([]teammate, len(people))
				for i, person := range people {
					team[i] = teammate{
						Member: person.ID, Name: person.Name, Position: person.Position, Responsibilities: person.Responsibilities,
					}
				}

				return team, nil
			}),
		ai.Function("try_deadline", "Computes, with workdays and holidays, whether stages fit by a day.",
			func(_ context.Context, in trial) (verdict, error) {
				day, err := date.Parse(in.Date)
				if err != nil {
					return verdict{}, fmt.Errorf("date is not YYYY-MM-DD")
				}
				list := make([]deadlines.Step, len(in.Stages))
				for i, stage := range in.Stages {
					list[i] = deadlines.Step{Key: stage.Key, Days: stage.Days, After: stage.After, Person: stage.Person}
				}
				plan, err := deadlines.Plan(today, list)
				if err != nil {
					return verdict{}, err
				}
				result := verdict{
					Fits: plan.Fits(day), Available: deadlines.Workdays(today, day), Needed: plan.Days, FirstDate: plan.End.String(),
				}
				for _, slot := range plan.Slots {
					if slot.Critical {
						result.Critical = append(result.Critical, slot.Key)
					}
				}

				return result, nil
			}),
	}
}

func message(blocks ...string) string { return strings.Join(blocks, "\n") }

// teller returns the maestro's settings and the workspace's own words.
func teller(ctx context.Context, workspaceID int64) (models.Maestro, models.Workspace, error) {
	maestro, err := maestros.Find(ctx, workspaceID)
	if err != nil {
		return maestro, models.Workspace{}, err
	}
	workspace, err := workspaces.Get(ctx, workspaceID)

	return maestro, workspace, err
}
