package models

import (
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
)

// MeetingStatus is where a planning meeting is.
type MeetingStatus string

const (
	// MeetingThinking waits for the maestro.
	MeetingThinking MeetingStatus = "thinking"
	// MeetingAsking waits for the person.
	MeetingAsking MeetingStatus = "asking"
	// MeetingFailed is a maestro that could not answer. What the person said is
	// kept, and they may ask again.
	MeetingFailed MeetingStatus = "failed"
	// MeetingPlanned has a plan, which waits for the person to change, approve, or
	// reject it.
	MeetingPlanned MeetingStatus = "planned"
	// MeetingApproved became a project.
	MeetingApproved MeetingStatus = "approved"
	// MeetingRejected ended with nothing made.
	MeetingRejected MeetingStatus = "rejected"
)

// OpenMeetings are the states in which a meeting can be taken up again.
var OpenMeetings = []MeetingStatus{MeetingThinking, MeetingAsking, MeetingFailed, MeetingPlanned}

// Meeting is where a person and the maestro turn a goal into a plan. It belongs
// to who started it.
type Meeting struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	UserID      int64 `json:"user_id"`
	// CreationKey names the request that made it, so that repeating it makes no
	// other.
	CreationKey string        `json:"-"`
	Goal        string        `json:"goal"`
	Title       string        `json:"title"`
	Status      MeetingStatus `json:"status"`
	// Round counts what changed the course of the meeting. An answer of the
	// maestro to an older round is not taken.
	Round int `json:"round"`
	// QuestionLimit is how many questions the maestro had when it started.
	QuestionLimit int                   `json:"question_limit"`
	Failure       *string               `json:"failure"`
	State         db.JSON[MeetingState] `json:"state"`
	CreatedAt     time.Time             `json:"created_at"`
	UpdatedAt     time.Time             `json:"updated_at"`
}

// MeetingState is what is known so far.
type MeetingState struct {
	Facts    []MeetingFact    `json:"facts"`
	Stages   []MeetingStage   `json:"stages"`
	Deadline *MeetingDeadline `json:"deadline"`
	// Fixed holds the durations that are not the maestro's to estimate anymore, by
	// the key of the stage.
	Fixed map[string]MeetingDuration `json:"fixed"`
	// Cut is the smaller project the maestro proposes, should time be short.
	Cut *MeetingCut `json:"cut"`
	// MoveConsequence is what it costs to end later.
	MoveConsequence string `json:"move_consequence"`
	// Understood and Unclear are excerpts of the goal.
	Understood []string `json:"understood"`
	Unclear    string   `json:"unclear"`
}

// MeetingFactState is how sure a fact is.
type MeetingFactState string

const (
	FactConfirmed MeetingFactState = "confirmed"
	// FactOpen is still to be decided or checked.
	FactOpen MeetingFactState = "open"
	// FactDiscarded stopped being true with the last answer.
	FactDiscarded MeetingFactState = "discarded"
)

// MeetingFact is something the person said or confirmed.
type MeetingFact struct {
	Key string `json:"key"`
	// Label is what it is about, and Text what it says.
	Label string           `json:"label"`
	Text  string           `json:"text"`
	State MeetingFactState `json:"state"`
	// Turn is the position of the turn whose answer it came from. Zero is the goal.
	Turn int `json:"turn"`
	// New is a fact that the last answer brought.
	New bool `json:"new"`
}

// MeetingStage is a part of the project and how long the maestro thinks it takes.
type MeetingStage struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	// Milestone is the state of the project once it ends, such as "Photos ready".
	Milestone string   `json:"milestone"`
	Days      int      `json:"days"`
	After     []string `json:"after"`
	// Person is the member who does it, or zero.
	Person int64 `json:"person"`
	// Reduced is how long it takes in the smaller project: zero takes it out, and
	// nil leaves it as it is.
	Reduced *int `json:"reduced"`
	// Path names one of two ways that run side by side. Empty is both.
	Path string `json:"path"`
	// Settled is a stage about which nothing is left to ask.
	Settled bool `json:"settled"`
}

// MeetingDuration is a duration a person decided.
type MeetingDuration struct {
	// Days is zero for a stage that was cut.
	Days int `json:"days"`
	// Turn is the position of the decision it came from, or zero when the person
	// corrected it by hand.
	Turn int `json:"turn"`
}

// MeetingDeadline is when the project ends.
type MeetingDeadline struct {
	// Date is zero while there is only what was Said, such as "the end of the year".
	Date date.Date `json:"date,omitzero"`
	Said string    `json:"said"`
	// Label is what happens on the day.
	Label string `json:"label"`
	// Firm is a day the person chose or named.
	Firm bool `json:"firm"`
	// Turn is the position of the turn it came from.
	Turn int `json:"turn"`
	// Decided is a day chosen on the calendar, or in the decision over time that
	// was short. No text of the maestro changes it.
	Decided bool `json:"decided"`
}

// MeetingCut is the smaller project. The stages say how much shorter it is.
type MeetingCut struct {
	Title       string `json:"title"`
	Consequence string `json:"consequence"`
	Submit      string `json:"submit"`
}

// TurnKind is the shape of the answer a turn asks for.
type TurnKind string

const (
	TurnNumber  TurnKind = "number"
	TurnOptions TurnKind = "options"
	TurnDate    TurnKind = "date"
	TurnPerson  TurnKind = "person"
	TurnSplit   TurnKind = "split"
	TurnYesNo   TurnKind = "yes_no"
	TurnText    TurnKind = "text"
	// TurnDeadline is the decision over a day that does not fit. The server makes
	// it, and it takes no question from the maestro.
	TurnDeadline TurnKind = "deadline"
	// TurnClose ends the questions.
	TurnClose TurnKind = "close"
)

// MeetingTurn is one thing the maestro said and asked.
type MeetingTurn struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	MeetingID   int64 `json:"meeting_id"`
	Position    int   `json:"position"`
	// Round is the one of the meeting that made it. There is one turn for each.
	Round int      `json:"round"`
	Kind  TurnKind `json:"kind"`
	// Counted takes one from the questions the maestro has.
	Counted bool                 `json:"counted"`
	Topic   string               `json:"topic"`
	Content db.JSON[TurnContent] `json:"content"`
	// SupersededAt is when something the person changed made it meaningless.
	SupersededAt *time.Time `json:"superseded_at"`
	CreatedAt    time.Time  `json:"created_at"`
}

// TurnContent is what the screen needs for a turn, all of it checked. Only the
// part of its kind is there.
type TurnContent struct {
	Speech   string `json:"speech"`
	Question string `json:"question"`
	// OpenQuestion asks the same of who answers in their own words.
	OpenQuestion string       `json:"open_question"`
	Submit       string       `json:"submit"`
	Number       *TurnAmount  `json:"number,omitempty"`
	Options      []TurnOption `json:"options,omitempty"`
	Split        *TurnHalves  `json:"split,omitempty"`
	// Date is the day the maestro suggests.
	Date *date.Date `json:"date,omitempty"`
	// Person is the member the maestro suggests, or zero.
	Person int64 `json:"person,omitempty"`
}

// TurnAmount is a number to fill in.
type TurnAmount struct {
	// Label is the question of a number inside an option.
	Label     string `json:"label,omitempty"`
	Unit      string `json:"unit"`
	Min       int    `json:"min"`
	Max       int    `json:"max"`
	Suggested int    `json:"suggested"`
}

// TurnOption is one way to go.
type TurnOption struct {
	Label       string      `json:"label"`
	Consequence string      `json:"consequence"`
	Amount      *TurnAmount `json:"amount,omitempty"`
	Measure     *TurnChange `json:"measure,omitempty"`
	// Goal is how the goal reads with this option, and GoalUnknown how it reads
	// for who does not know the numbers.
	Goal        string `json:"goal,omitempty"`
	GoalUnknown string `json:"goal_unknown,omitempty"`
	// Routine has no day on which it ends, so it is not a project.
	Routine bool `json:"routine,omitempty"`
}

// TurnChange is how much something should change, from one number to another.
type TurnChange struct {
	Label string `json:"label"`
}

// TurnHalves is an amount to share between two parts.
type TurnHalves struct {
	Total     int    `json:"total"`
	Unit      string `json:"unit"`
	Left      string `json:"left"`
	Right     string `json:"right"`
	Suggested int    `json:"suggested"`
	// Alternatives are short answers for who sees that it is not a matter of sharing.
	Alternatives []string `json:"alternatives"`
}

// MeetingAnswer is what the person answered to a turn. The ones they changed
// stay as history.
type MeetingAnswer struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	MeetingID   int64 `json:"meeting_id"`
	// TurnID is nil for what they said about the goal itself, after giving it.
	TurnID *int64               `json:"turn_id"`
	Value  db.JSON[AnswerValue] `json:"value"`
	// Text is the answer in words, as the person sees it.
	Text         string     `json:"text"`
	Spoken       bool       `json:"spoken"`
	SupersededAt *time.Time `json:"superseded_at"`
	CreatedAt    time.Time  `json:"created_at"`
}

// AnswerValue is an answer in the shape its turn asked for. All of it is empty
// for an answer in the person's own words.
type AnswerValue struct {
	// Number is the amount, inside an option or on its own, and the left half.
	Number *int `json:"number,omitempty"`
	Option *int `json:"option,omitempty"`
	// From and To are the two ends of a measure. Nil is not known.
	From   *int       `json:"from,omitempty"`
	To     *int       `json:"to,omitempty"`
	Date   *date.Date `json:"date,omitempty"`
	Person *int64     `json:"person,omitempty"`
	Yes    *bool      `json:"yes,omitempty"`
	// Way is how time that was short was solved.
	Way string `json:"way,omitempty"`
}

// The two ways out of a day that does not fit.
const (
	WayCut  = "cut"
	WayMove = "move"
)

// RevisionStatus is where a change to an earlier answer is.
type RevisionStatus string

const (
	RevisionThinking RevisionStatus = "thinking"
	// RevisionReady shows what would change, and waits for the person.
	RevisionReady     RevisionStatus = "ready"
	RevisionFailed    RevisionStatus = "failed"
	RevisionApplied   RevisionStatus = "applied"
	RevisionDiscarded RevisionStatus = "discarded"
)

// OpenRevisions are the states in which a change is on the screen.
var OpenRevisions = []RevisionStatus{RevisionThinking, RevisionReady, RevisionFailed}

// MeetingRevision is a change to an earlier answer, seen before it is made.
type MeetingRevision struct {
	ID          int64 `json:"id"`
	WorkspaceID int64 `json:"workspace_id"`
	MeetingID   int64 `json:"meeting_id"`
	// TurnID is nil for a change to the goal.
	TurnID *int64               `json:"turn_id"`
	Value  db.JSON[AnswerValue] `json:"value"`
	Text   string               `json:"text"`
	Spoken bool                 `json:"spoken"`
	// Round is the one of the meeting it was asked in. It is not applied to another.
	Round     int                     `json:"round"`
	Status    RevisionStatus          `json:"status"`
	Failure   *string                 `json:"failure"`
	Result    db.JSON[RevisionResult] `json:"result"`
	CreatedAt time.Time               `json:"created_at"`
	UpdatedAt time.Time               `json:"updated_at"`
}

// RevisionResult is what would change.
type RevisionResult struct {
	Speech   string            `json:"speech"`
	Question string            `json:"question"`
	Title    string            `json:"title"`
	State    MeetingState      `json:"state"`
	Turns    []RevisionVerdict `json:"turns"`
	// CurrentHolds is whether the question the meeting was at still makes sense.
	CurrentHolds bool `json:"current_holds"`
}

// RevisionVerdict is what happens to one later answer.
type RevisionVerdict struct {
	TurnID int64  `json:"turn_id"`
	Keeps  bool   `json:"keeps"`
	Note   string `json:"note"`
}
