package meetings

import (
	"context"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/lang"
	"go.laravel.com/model"

	"app/deadlines"
	"app/models"
	"app/workspaces"
)

// Answer is what the person sends: a value in the shape of the turn, or their own
// words.
type Answer struct {
	Value models.AnswerValue
	// Text is the person's own words. With it, the value is not read.
	Text   string
	Spoken bool
}

// Answer takes the answer to the turn that waits for one, and goes on.
func (s *Service) Answer(ctx context.Context, by workspaces.Membership, meetingID, turnID int64, answer Answer) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		turn := t.current()
		if t.meeting.Status != models.MeetingAsking || turn == nil || turn.ID != turnID {
			return ErrStale
		}
		answer, err = t.settle(ctx, *turn, answer)
		if err != nil {
			return err
		}
		if err := discard(ctx, t.meeting); err != nil {
			return err
		}
		if err := t.record(ctx, &turn.ID, answer); err != nil {
			return err
		}
		t.meeting.State.V = t.apply(t.meeting.State.V, *turn, answer)
		if turn.Kind != models.TurnDeadline && answer.Value.Date != nil && short(t.today, t.meeting.State.V) {
			t.meeting.Round++

			return t.ask(ctx, outOfTime(ctx, t.today, t.meeting.State.V))
		}

		return t.goOn(ctx)
	})
}

func (t *talk) record(ctx context.Context, turnID *int64, answer Answer) error {
	row := models.MeetingAnswer{
		WorkspaceID: t.meeting.WorkspaceID, MeetingID: t.meeting.ID, TurnID: turnID,
		Value: db.NewJSON(answer.Value), Text: answer.Text, Spoken: answer.Spoken,
	}
	if err := model.Create(ctx, &row); err != nil {
		return fmt.Errorf("save answer: %w", err)
	}

	return nil
}

// apply makes the decisions that do not need the maestro: the day, and the way
// out of one that does not fit.
func (t talk) apply(state models.MeetingState, turn models.MeetingTurn, answer Answer) models.MeetingState {
	if answer.Value.Date != nil {
		return decide(state, *answer.Value.Date, turn.Position)
	}
	if answer.Value.Way != "" {
		return take(state, answer.Value.Way, ways(t.today, state)[answer.Value.Way], turn.Position)
	}

	return state
}

// settle checks the answer against its turn, and puts it in words.
func (t talk) settle(ctx context.Context, turn models.MeetingTurn, answer Answer) (Answer, error) {
	if text := strings.TrimSpace(answer.Text); text != "" {
		if utf8.RuneCountInString(text) > MaxWords {
			return answer, ErrAnswer
		}

		return Answer{Text: text, Spoken: answer.Spoken}, nil
	}

	given, content := answer.Value, turn.Content.V
	settled := Answer{}
	switch turn.Kind {
	case models.TurnNumber:
		if !within(given.Number, *content.Number) {
			return answer, ErrAnswer
		}
		settled.Value.Number = given.Number
		settled.Text = strings.TrimSpace(strconv.Itoa(*given.Number) + " " + content.Number.Unit)
	case models.TurnOptions:
		if given.Option == nil || *given.Option < 0 || *given.Option >= len(content.Options) {
			return answer, ErrAnswer
		}

		return choose(content.Options[*given.Option], given)
	case models.TurnSplit:
		split := content.Split
		if given.Number == nil || *given.Number < 0 || *given.Number > split.Total {
			return answer, ErrAnswer
		}
		settled.Value.Number = given.Number
		settled.Text = lang.Get(ctx, "meeting.answer.split",
			"left", *given.Number, "left_name", split.Left, "right", split.Total-*given.Number, "right_name", split.Right)
	case models.TurnDate:
		day := given.Date
		if day == nil || !deadlines.Workday(*day) || day.Before(t.today) || day.After(t.today.AddYears(maxYears)) {
			return answer, ErrAnswer
		}
		settled.Value.Date, settled.Text = day, dayText(ctx, t.today, *day)
	case models.TurnPerson:
		team, err := workspaces.Assignable(ctx, t.meeting.WorkspaceID)
		if err != nil {
			return answer, err
		}
		at := slices.IndexFunc(team, func(person workspaces.Person) bool { return given.Person != nil && person.ID == *given.Person })
		if at < 0 {
			return answer, ErrAnswer
		}
		settled.Value.Person, settled.Text = given.Person, team[at].Name
	case models.TurnYesNo:
		if given.Yes == nil {
			return answer, ErrAnswer
		}
		settled.Value.Yes, settled.Text = given.Yes, lang.Get(ctx, "meeting.answer.no")
		if *given.Yes {
			settled.Text = lang.Get(ctx, "meeting.answer.yes")
		}
	case models.TurnDeadline:
		state := t.meeting.State.V
		// Worked out again: what fitted when the page opened may not fit today.
		out, possible := ways(t.today, state)[given.Way]
		if !possible {
			return answer, ErrAnswer
		}
		settled.Value.Way, settled.Text = given.Way, lang.Get(ctx, "meeting.answer.move", "day", dayText(ctx, t.today, out.day))
		if given.Way == models.WayCut {
			settled.Text = state.Cut.Title + ". " + state.Cut.Consequence
		}
	default:
		// A turn of text, and the closing, take only the person's own words.
		return answer, ErrAnswer
	}

	return settled, nil
}

func within(number *int, amount models.TurnAmount) bool {
	return number != nil && *number >= amount.Min && *number <= amount.Max
}

func choose(option models.TurnOption, given models.AnswerValue) (Answer, error) {
	if option.Routine {
		return Answer{}, ErrRoutine
	}
	settled := Answer{Value: models.AnswerValue{Option: given.Option}, Text: option.Label}
	switch {
	case option.Amount != nil:
		if !within(given.Number, *option.Amount) {
			return Answer{}, ErrAnswer
		}
		settled.Value.Number = given.Number
		settled.Text += ": " + strings.TrimSpace(strconv.Itoa(*given.Number)+" "+option.Amount.Unit)
	case option.Measure != nil && (given.From != nil || given.To != nil):
		if given.From == nil || given.To == nil || min(*given.From, *given.To) < 0 || max(*given.From, *given.To) > maxAmount {
			return Answer{}, ErrAnswer
		}
		settled.Value.From, settled.Value.To = given.From, given.To
		settled.Text = strings.NewReplacer("{from}", strconv.Itoa(*given.From), "{to}", strconv.Itoa(*given.To)).Replace(option.Goal)
	case option.Measure != nil:
		settled.Text = option.GoalUnknown
	case option.Goal != "":
		settled.Text = option.Goal
	}

	return settled, nil
}

// Estimate corrects how long a stage takes. The count is made again, and a day
// that stops fitting, or starts to, changes what the meeting asks.
func (s *Service) Estimate(ctx context.Context, by workspaces.Membership, meetingID int64, key string, days int) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		t, err := find(ctx, by.WorkspaceID, by.UserID, meetingID, true)
		if err != nil {
			return err
		}
		turn := t.current()
		if t.meeting.Status != models.MeetingAsking || turn == nil {
			return ErrStale
		}
		state := t.meeting.State.V
		at := slices.IndexFunc(state.Stages, func(stage models.MeetingStage) bool { return stage.Key == key })
		if at < 0 || days < 1 || days > deadlines.MaxDays {
			return ErrAnswer
		}
		fixed := map[string]models.MeetingDuration{key: {Days: days}}
		for other, duration := range state.Fixed {
			if other != key {
				fixed[other] = duration
			}
		}
		state.Stages = slices.Clone(state.Stages)
		state.Stages[at].Days = days
		if reduced := state.Stages[at].Reduced; reduced != nil && *reduced > days {
			state.Stages[at].Reduced = nil
		}
		state.Fixed = fixed
		t.meeting.State.V = state
		if err := discard(ctx, t.meeting); err != nil {
			return err
		}

		late := short(t.today, state)
		switch {
		case late && turn.Kind != models.TurnDeadline:
			if err := t.supersede(ctx, turn.ID); err != nil {
				return err
			}
			t.meeting.Round++

			return t.ask(ctx, outOfTime(ctx, t.today, state))
		case !late && turn.Kind == models.TurnDeadline:
			if err := t.supersede(ctx, turn.ID); err != nil {
				return err
			}

			return t.goOn(ctx)
		}

		return save(ctx, t.meeting)
	})
}

// dayText writes a day as it is read, with its year only when it is not this one.
func dayText(ctx context.Context, today, day date.Date) string {
	month := lang.Get(ctx, "date.month."+strconv.Itoa(int(day.Month)))
	if day.Year != today.Year {
		return lang.Get(ctx, "date.day_of_year", "day", day.Day, "month", month, "year", day.Year)
	}

	return lang.Get(ctx, "date.day", "day", day.Day, "month", month)
}
