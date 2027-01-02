package meetings

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"go.laravel.com/date"

	"app/deadlines"
	"app/models"
	"app/prompts"
	"app/workspaces"
)

// Reply is what the maestro answers: one turn, and all it knows so far. The
// limits are also in the prompts package, which a tag cannot read.
type Reply struct {
	Speech       string `json:"speech" ai:"max_len=160" description:"What you say first: react to the last answer in one or two short sentences. Never a question."`
	Question     string `json:"question" ai:"min_len=1,max_len=90" description:"The one question of this turn. For close, ask whether you may build the plan."`
	OpenQuestion string `json:"open_question" ai:"max_len=90" description:"The same question for who answers in their own words, such as 'How are the photos?'."`
	Topic        string `json:"topic" ai:"max_len=20" description:"One or two words naming the subject, such as 'Budget'. Empty for close."`
	Kind         string `json:"kind" ai:"enum=number|options|date|person|split|yes_no|text|close" description:"The shape of the answer you expect."`
	Submit       string `json:"submit" ai:"max_len=24" description:"The button that sends the answer, such as 'That is it'. Empty for the usual one."`

	Number  *Amount  `json:"number" description:"Only for kind number."`
	Options []Option `json:"options" ai:"max_len=4" description:"Only for kind options: 2 to 4 concrete guesses."`
	Split   *Halves  `json:"split" description:"Only for kind split."`
	Date    string   `json:"date" ai:"max_len=10" description:"Only for kind date: the day you suggest, YYYY-MM-DD. Empty to suggest the first that fits."`
	Person  int64    `json:"person" description:"Only for kind person: the member_id you suggest, or 0."`

	Understanding
}

// Understanding is all the maestro knows so far. It is whole on every answer.
type Understanding struct {
	Title    string    `json:"title" ai:"max_len=60" description:"A short name for the project."`
	Facts    []Fact    `json:"facts" ai:"max_len=16" description:"Everything known that shapes the plan, most important first."`
	Stages   []Stage   `json:"stages" ai:"max_len=12" description:"The big parts of the project in order. Empty while you know too little to estimate."`
	Deadline *Deadline `json:"deadline" description:"When it ends. Null while nobody said."`
	Cut      *Cut      `json:"cut" description:"The smaller project you would propose if time were short. Null if nothing can be left out."`
	// MoveConsequence is the other way out.
	MoveConsequence string   `json:"move_consequence" ai:"max_len=140" description:"What it costs the person to end later, in one sentence."`
	Understood      []string `json:"understood" ai:"max_len=5" description:"Exact excerpts of the goal that you understood, each at most five words."`
	Unclear         string   `json:"unclear" ai:"max_len=40" description:"The exact excerpt of the goal that could mean many things, or empty."`
}

// Amount is a number to fill in.
type Amount struct {
	Label     string `json:"label" ai:"max_len=40" description:"Inside an option, the question of the number, such as 'How many are missing?'. Empty otherwise."`
	Unit      string `json:"unit" ai:"max_len=16" description:"What is counted, in the plural."`
	Min       int    `json:"min"`
	Max       int    `json:"max"`
	Suggested int    `json:"suggested"`
}

// Option is one way to go.
type Option struct {
	Label       string  `json:"label" ai:"min_len=1,max_len=48"`
	Consequence string  `json:"consequence" ai:"max_len=90" description:"What choosing it does to the plan."`
	Amount      *Amount `json:"amount" description:"A number this option needs, or null."`
	Measure     string  `json:"measure" ai:"max_len=32" description:"Only to make a vague goal concrete: what would be measured, such as 'Orders per month'. Empty otherwise."`
	Goal        string  `json:"goal" ai:"max_len=140" description:"Only to make a vague goal concrete: the person's goal rewritten with this option. With a measure, use {from} and {to}."`
	GoalUnknown string  `json:"goal_unknown" ai:"max_len=140" description:"The same rewritten goal without the numbers. Only with a measure."`
	Routine     bool    `json:"routine" description:"True when this has no day on which it ends, so it is a routine and not a project."`
}

// Halves is an amount to share between two parts.
type Halves struct {
	Total        int      `json:"total"`
	Unit         string   `json:"unit" ai:"max_len=16"`
	Left         string   `json:"left" ai:"min_len=1,max_len=20"`
	Right        string   `json:"right" ai:"min_len=1,max_len=20"`
	Suggested    int      `json:"suggested" description:"How much you suggest for the left."`
	Alternatives []string `json:"alternatives" ai:"max_len=2" description:"Short answers, at most 30 characters, for who sees that it is not a matter of sharing."`
}

// Fact is something known.
type Fact struct {
	Key      string `json:"key" ai:"min_len=1,max_len=40" description:"Short and stable from turn to turn, in English, such as budget."`
	Label    string `json:"label" ai:"min_len=1,max_len=16" description:"What it is about, in one word or two, such as 'Where'."`
	Text     string `json:"text" ai:"min_len=1,max_len=60" description:"The fact in a few words."`
	State    string `json:"state" ai:"enum=confirmed|open" description:"confirmed only for what the person said or chose. Anything you assume, or have yet to check, is open."`
	FromTurn int    `json:"from_turn" description:"The turn whose answer says it, or 0 for the goal."`
}

// Stage is a part of the project.
type Stage struct {
	Key         string   `json:"key" ai:"min_len=1,max_len=40" description:"Short and stable from turn to turn, in English."`
	Name        string   `json:"name" ai:"min_len=1,max_len=24" description:"The work, in one or two words."`
	Milestone   string   `json:"milestone" ai:"min_len=1,max_len=28" description:"The state of the project once it ends, such as 'Photos ready'."`
	Days        int      `json:"days" ai:"min=1,max=260" description:"Your estimate, in workdays."`
	After       []string `json:"after" ai:"max_len=12" description:"The keys of the stages it has to wait for."`
	Person      int64    `json:"person" description:"The member_id of who does it, only when the person said so. 0 otherwise."`
	ReducedDays *int     `json:"reduced_days" description:"Its workdays in the smaller project of cut: 0 when it is left out, null when it does not change."`
	Path        string   `json:"path" ai:"max_len=16" description:"Only when the project has two fronts that run side by side: the name of this stage's front. Empty for what serves both."`
	Settled     bool     `json:"settled" description:"True when nothing about it is left to ask."`
}

// Deadline is when the project ends.
type Deadline struct {
	Date     string `json:"date" ai:"max_len=10" description:"YYYY-MM-DD. For a vague time, its last day. Empty if it cannot be one."`
	Said     string `json:"said" ai:"max_len=32" description:"How the person said it, such as 'End of the year'."`
	Label    string `json:"label" ai:"max_len=24" description:"What happens on the day, such as 'Opening'."`
	Firm     bool   `json:"firm" description:"True only when the person named an exact day."`
	FromTurn int    `json:"from_turn" description:"The turn whose answer says it, or 0 for the goal."`
}

// Cut is the smaller project.
type Cut struct {
	Title       string `json:"title" ai:"min_len=1,max_len=40" description:"Such as 'Half now, on the same day'."`
	Consequence string `json:"consequence" ai:"min_len=1,max_len=140" description:"What is left out, and what becomes of it."`
	Submit      string `json:"submit" ai:"min_len=1,max_len=24" description:"The button that chooses it."`
}

// room is what an answer of the maestro is checked against.
type room struct {
	today date.Date
	team  []workspaces.Person
	// answered is the positions of the turns with an answer.
	answered []int
	// words is everything the person wrote, in lowercase.
	words string
	// decided is a day the person already chose.
	decided bool
	// closing leaves no question: whatever the turn asks is not used.
	closing bool
}

// The ways in which an answer may ask for what does not exist. They go back to
// the model, so they name the field.
func (r room) check(reply Reply) error {
	problems := []error{r.checkUnderstanding(reply.Understanding)}
	add := func(format string, arguments ...any) { problems = append(problems, fmt.Errorf(format, arguments...)) }

	if r.closing {
		return problems[0]
	}
	if reply.Kind != string(models.TurnClose) && strings.TrimSpace(reply.Topic) == "" {
		add("topic is empty")
	}
	switch models.TurnKind(reply.Kind) {
	case models.TurnNumber:
		if reply.Number == nil {
			add("number is missing")
		} else {
			problems = append(problems, checkAmount("number", *reply.Number))
		}
	case models.TurnOptions:
		problems = append(problems, r.checkOptions(reply.Options))
	case models.TurnSplit:
		if split := reply.Split; split == nil {
			add("split is missing")
		} else if split.Total < 2 || split.Total > maxAmount || split.Suggested < 0 || split.Suggested > split.Total {
			add("split.total or split.suggested is out of range")
		}
	case models.TurnDate:
		if reply.Date != "" {
			if _, err := r.day(reply.Date); err != nil {
				add("date %w", err)
			}
		}
	case models.TurnPerson:
		if len(r.team) == 0 {
			add("nobody can be given work: ask something else")
		}
		if reply.Person != 0 && !r.knows(reply.Person) {
			add("person is not the member_id of anyone in the team")
		}
	case models.TurnClose:
		if !r.decided && (reply.Deadline == nil || !reply.Deadline.Firm) {
			add("close needs a firm deadline: ask for the day with kind date")
		}
	}
	problems = append(problems, r.checkWords(reply.Speech, reply.Question, reply.OpenQuestion))

	return errors.Join(problems...)
}

func (r room) checkUnderstanding(known Understanding) error {
	var problems []error
	add := func(format string, arguments ...any) { problems = append(problems, fmt.Errorf(format, arguments...)) }

	seen := map[string]bool{}
	for _, fact := range known.Facts {
		if seen[fact.Key] {
			add("fact %q is there twice", fact.Key)
		}
		seen[fact.Key] = true
		if fact.State == string(models.FactConfirmed) && !r.says(fact.FromTurn) {
			add("fact %q is confirmed by turn %d, which has no answer", fact.Key, fact.FromTurn)
		}
	}

	steps, paths := make([]deadlines.Step, len(known.Stages)), map[string]bool{}
	for i, stage := range known.Stages {
		steps[i] = deadlines.Step{Key: stage.Key, Days: stage.Days, After: stage.After}
		if stage.Person != 0 && !r.knows(stage.Person) {
			add("person of stage %q is not the member_id of anyone in the team", stage.Key)
		}
		if stage.ReducedDays != nil && (*stage.ReducedDays < 0 || *stage.ReducedDays > stage.Days) {
			add("reduced_days of stage %q is not between 0 and its days", stage.Key)
		}
		if stage.Path != "" {
			paths[stage.Path] = true
		}
	}
	if _, err := deadlines.Plan(r.today, steps); err != nil {
		add("stages: %w", err)
	}
	if len(paths) > 2 {
		add("there are more than two paths")
	}

	if deadline := known.Deadline; deadline != nil {
		if deadline.Date == "" && deadline.Firm {
			add("deadline is firm and has no date")
		}
		if deadline.Date == "" && strings.TrimSpace(deadline.Said) == "" {
			add("deadline says nothing: use null")
		}
		if deadline.Date != "" {
			if _, err := r.day(deadline.Date); err != nil {
				add("deadline.date %w", err)
			}
		}
		if !r.says(deadline.FromTurn) {
			add("deadline comes from turn %d, which has no answer", deadline.FromTurn)
		}
	}
	texts := []string{known.MoveConsequence}
	if known.Cut != nil {
		texts = append(texts, known.Cut.Title, known.Cut.Consequence, known.Cut.Submit)
	}

	return errors.Join(append(problems, r.checkWords(texts...))...)
}

// maxAmount keeps a number to what a screen can show.
const maxAmount = 1_000_000

func checkAmount(field string, amount Amount) error {
	if amount.Min < 0 || amount.Max > maxAmount || amount.Min >= amount.Max ||
		amount.Suggested < amount.Min || amount.Suggested > amount.Max {
		return fmt.Errorf("%s has limits that make no sense: 0 <= min <= suggested <= max <= %d", field, maxAmount)
	}

	return nil
}

func (r room) checkOptions(options []Option) error {
	if len(options) < 2 {
		return errors.New("options needs 2 to 4 of them")
	}
	var problems []error
	labels := map[string]bool{}
	projects := 0
	for i, option := range options {
		field := fmt.Sprintf("options[%d]", i)
		if labels[strings.ToLower(option.Label)] {
			problems = append(problems, fmt.Errorf("%s repeats a label", field))
		}
		labels[strings.ToLower(option.Label)] = true
		if option.Amount != nil {
			problems = append(problems, checkAmount(field+".amount", *option.Amount))
		}
		if option.Measure != "" && (option.Amount != nil || option.GoalUnknown == "" ||
			!strings.Contains(option.Goal, "{from}") || !strings.Contains(option.Goal, "{to}")) {
			problems = append(problems, fmt.Errorf("%s has a measure, so it needs goal with {from} and {to}, goal_unknown, and no amount", field))
		}
		if option.Measure == "" && strings.ContainsAny(option.Goal, "{}") {
			problems = append(problems, fmt.Errorf("%s.goal has a placeholder and no measure", field))
		}
		if !option.Routine {
			projects++
		}
		problems = append(problems, r.checkWords(option.Label, option.Consequence))
	}
	if projects == 0 {
		problems = append(problems, errors.New("options are all routines: offer at least one with an end"))
	}

	return errors.Join(problems...)
}

// A count of days belongs to the server. What the person wrote may be repeated.
var (
	invented    = regexp.MustCompile(`(?i)\d+\s*(dias?|semanas?|m[eê]s(es)?)\b`)
	placeholder = regexp.MustCompile(`\{[^}]*\}?`)
)

// The placeholders the server fills in what the maestro says about time.
var placeholders = []string{"{deadline}", "{first_date}", "{workdays}", "{missing}", "{slack}"}

func (r room) checkWords(texts ...string) error {
	for _, text := range texts {
		for _, count := range invented.FindAllString(text, -1) {
			if !strings.Contains(r.words, strings.ToLower(count)) {
				return fmt.Errorf("%q is a count you worked out: use a placeholder or leave it out", count)
			}
		}
		for _, found := range placeholder.FindAllString(text, -1) {
			if !slices.Contains(placeholders, found) {
				return fmt.Errorf("%q is not a placeholder", found)
			}
		}
	}

	return nil
}

func (r room) says(turn int) bool { return turn == 0 || slices.Contains(r.answered, turn) }

func (r room) knows(member int64) bool {
	return slices.ContainsFunc(r.team, func(person workspaces.Person) bool { return person.ID == member })
}

// maxYears is how far ahead a project may end.
const maxYears = 3

func (r room) day(text string) (date.Date, error) {
	day, err := date.Parse(text)
	if err != nil {
		return day, errors.New("is not a date as YYYY-MM-DD")
	}
	if day.Before(r.today) || day.After(r.today.AddYears(maxYears)) {
		return day, errors.New("is in the past or too far ahead")
	}

	return day, nil
}

// content turns a checked answer into what is kept of the turn.
func (reply Reply) content() models.TurnContent {
	content := models.TurnContent{
		Speech: prompts.Clean(reply.Speech), Question: prompts.Clean(reply.Question),
		OpenQuestion: prompts.Clean(reply.OpenQuestion), Submit: prompts.Clean(reply.Submit),
	}
	switch models.TurnKind(reply.Kind) {
	case models.TurnNumber:
		content.Number = new(reply.Number.kept())
	case models.TurnOptions:
		for _, option := range reply.Options {
			kept := models.TurnOption{
				Label: prompts.Clean(option.Label), Consequence: prompts.Clean(option.Consequence),
				Goal: prompts.Clean(option.Goal), GoalUnknown: prompts.Clean(option.GoalUnknown), Routine: option.Routine,
			}
			if option.Amount != nil {
				kept.Amount = new(option.Amount.kept())
			}
			if option.Measure != "" {
				kept.Measure = &models.TurnChange{Label: prompts.Clean(option.Measure)}
			}
			content.Options = append(content.Options, kept)
		}
	case models.TurnSplit:
		split := reply.Split
		content.Split = &models.TurnHalves{
			Total: split.Total, Unit: prompts.Clean(split.Unit), Left: prompts.Clean(split.Left),
			Right: prompts.Clean(split.Right), Suggested: split.Suggested,
		}
		for _, alternative := range split.Alternatives {
			if alternative = prompts.Clean(alternative); alternative != "" {
				content.Split.Alternatives = append(content.Split.Alternatives, alternative)
			}
		}
	case models.TurnDate:
		if day, err := date.Parse(reply.Date); err == nil {
			content.Date = &day
		}
	case models.TurnPerson:
		content.Person = reply.Person
	}

	return content
}

func (amount Amount) kept() models.TurnAmount {
	return models.TurnAmount{
		Label: prompts.Clean(amount.Label), Unit: prompts.Clean(amount.Unit),
		Min: amount.Min, Max: amount.Max, Suggested: amount.Suggested,
	}
}
