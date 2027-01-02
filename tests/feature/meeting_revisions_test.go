package feature_test

import (
	"fmt"
	"net/http"
	"strings"
	"testing"

	"go.laravel.com/ai"
	"go.laravel.com/aitest"
	"go.laravel.com/broadcasttest"

	"app/aiwork"
	"app/meetings"
	"app/models"
)

// reconsidered is what the maestro says of a change.
func reconsidered(holds bool, known meetings.Understanding, turns ...meetings.RevisedTurn) aitest.Reply {
	return aitest.Structured(meetings.Revised{
		Speech: "Então muda bastante.", Question: "Troco?", Turns: turns, CurrentHolds: holds, Understanding: known,
	})
}

func about(text string, turn int) meetings.Fact {
	return meetings.Fact{Key: "photos", Label: "Fotos", Text: text, State: "confirmed", FromTurn: turn}
}

// midway is a meeting with two answers, waiting for the third.
func midway(t *testing.T) (s *scene, pieces, photos int64) {
	t.Helper()
	s = open(t,
		said("number", "Peças", "Quantas peças?"),
		said("options", "Fotos", "Como estão as fotos?"),
		said("yes_no", "Estoque", "Já tem estoque?", knowing(about("10 fotos por fazer", 2))),
	)
	s.answer(map[string]any{"number": 24}).AssertNoContent()
	s.answer(map[string]any{"option": 1, "number": 10}).AssertNoContent()
	topics := s.view().Topics

	return s, topics[0].Turn.ID, topics[1].Turn.ID
}

func TestGoingBackShowsWhatChangesBeforeItDoes(t *testing.T) {
	s, pieces, photos := midway(t)
	before := s.view()
	fewer := winter()
	fewer.Stages = fewer.Stages[:5]
	s.fake.Respond(reconsidered(true, fewer, meetings.RevisedTurn{Turn: 2, Note: "Não precisa mais"}))

	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "number": 14}).AssertNoContent()
	view := s.view()
	change := view.Revision
	if change == nil || change.Status != models.RevisionReady || change.TurnID != pieces || change.Answer.Text != "14 peças" ||
		change.Question != "Troco?" || len(change.Later) != 1 || change.Later[0].TurnID != photos || change.Later[0].Keeps || !change.CurrentHolds {
		t.Fatalf("change = %+v", change)
	}
	if fact := change.Facts[1]; fact.State != models.FactDiscarded || fact.Text != "10 fotos por fazer" {
		t.Errorf("facts = %+v", change.Facts)
	}
	if len(change.Line.Milestones) != 5 || len(view.Line.Milestones) != 7 {
		t.Errorf("the lines have %d and %d milestones", len(change.Line.Milestones), len(view.Line.Milestones))
	}
	if view.Turn.ID != before.Turn.ID || view.Topics[0].Answer.Text != "24 peças" {
		t.Error("the meeting changed before it was confirmed")
	}
	asked := s.fake.Requests()[3].LastUserText()
	if !strings.Contains(asked, `"answer":"14 peças"`) || !strings.Contains(asked, `<data name="later_turns">[{"turn":2`) {
		t.Errorf("the model was asked %s", asked)
	}

	s.client.PutJSON(s.path("revisions", change.ID), nil).AssertNoContent()
	after := s.view()
	if after.Revision != nil || after.Turn == nil || after.Turn.ID != before.Turn.ID || len(after.Topics) != 2 || after.Topics[0].Answer.Text != "14 peças" {
		t.Errorf("after = %+v", after)
	}
	// What was answered before is still there, as history.
	if s.count("meeting_answers") != 3 || s.count("meeting_turns") != 3 {
		t.Error("the history is gone")
	}
	// Neither going back nor confirming takes from the questions left.
	s.say(said("yes_no", "B", "E agora?"))
	s.answer(map[string]any{"yes": true}).AssertNoContent()
	if last := s.fake.Requests()[4].LastUserText(); !strings.Contains(last, `<data name="questions_left">8</data>`) {
		t.Errorf("the questions left are wrong: %s", last)
	}
	s.client.PutJSON(s.path("revisions", change.ID), nil).AssertConflict()
}

func TestLeavingAChangeChangesNothing(t *testing.T) {
	s, pieces, _ := midway(t)
	before := fmt.Sprintf("%+v", s.view().Topics[0].Answer)
	s.fake.Respond(reconsidered(true, winter(), meetings.RevisedTurn{Turn: 2, Keeps: true}))
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "number": 14}).AssertNoContent()
	change := s.view().Revision.ID

	s.client.DeleteJSON(s.path("revisions"), nil).AssertNoContent()
	view := s.view()
	if view.Revision != nil || fmt.Sprintf("%+v", view.Topics[0].Answer) != before || view.Turn.Question != "Já tem estoque?" {
		t.Errorf("view = %+v", view)
	}
	s.client.PutJSON(s.path("revisions", change), nil).AssertConflict()
}

func TestAChangeThatDropsTheCurrentQuestionAsksAnother(t *testing.T) {
	s, pieces, _ := midway(t)
	s.fake.Respond(reconsidered(false, winter(), meetings.RevisedTurn{Turn: 2, Keeps: true}))
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "text": "Ainda não sei"}).AssertNoContent()
	s.say(said("yes_no", "B", "E agora?"))

	s.client.PutJSON(s.path("revisions", s.view().Revision.ID), nil).AssertNoContent()
	s.asks(models.TurnYesNo, "E agora?")
	if topics := s.view().Topics; len(topics) != 3 || topics[1].Answer == nil {
		t.Errorf("topics = %+v", topics)
	}
}

func TestTwoTabsMakeOneChange(t *testing.T) {
	s, pieces, photos := midway(t)
	s.fake.Respond(
		reconsidered(true, winter(), meetings.RevisedTurn{Turn: 2, Keeps: true}),
		reconsidered(true, winter()),
	)
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "number": 14}).AssertNoContent()
	first := s.view().Revision.ID
	// The other tab starts another: the first is no longer what anyone sees.
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": photos, "option": 0}).AssertNoContent()
	second := s.view().Revision.ID

	s.client.PutJSON(s.path("revisions", first), nil).AssertConflict()
	// And answering takes the change that was open away.
	s.say(said("yes_no", "B", "E agora?"))
	s.answer(map[string]any{"yes": true}).AssertNoContent()
	s.client.PutJSON(s.path("revisions", second), nil).AssertConflict()
	if view := s.view(); view.Topics[0].Answer.Text != "24 peças" || view.Topics[1].Answer.Text != "Falta uma parte: 10 peças" {
		t.Errorf("topics = %+v", view.Topics)
	}
}

func TestAChangeNeedsAnAnsweredTurnAndAValidAnswer(t *testing.T) {
	s, pieces, _ := midway(t)
	current := s.view().Turn.ID

	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": current, "yes": true}).AssertConflict()
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": 999_999, "yes": true}).AssertConflict()
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "number": 0}).AssertUnprocessable()
	if s.count("meeting_revisions") != 0 {
		t.Error("a change was opened")
	}
}

func TestAChangeThatFailedCanBeTriedAgain(t *testing.T) {
	s, pieces, _ := midway(t)
	s.fake.Respond(aitest.Fail(&ai.ProviderError{Status: 500}))
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "number": 14}).AssertNoContent()
	change := s.view().Revision
	if change.Status != models.RevisionFailed || change.Failure != string(aiwork.Unavailable) || change.Answer.Text != "14 peças" {
		t.Fatalf("change = %+v", change)
	}
	s.client.PutJSON(s.path("revisions", change.ID), nil).AssertConflict()

	// It says nothing of a later answer, and then that a fact comes from one that falls.
	s.fake.Respond(
		reconsidered(true, winter()),
		reconsidered(true, winter(), meetings.RevisedTurn{Turn: 2, Keeps: true}),
	)
	s.client.PostJSON(s.path("revisions", change.ID, "attempts"), nil).AssertNoContent()
	if change := s.view().Revision; change.Status != models.RevisionReady {
		t.Errorf("change = %+v", change)
	}
	s.client.PostJSON(s.path("revisions", change.ID, "attempts"), nil).AssertConflict()
}

func TestWhatFallsCannotKeepAFact(t *testing.T) {
	s, pieces, _ := midway(t)
	known := winter()
	known.Facts = append(known.Facts, about("10 fotos por fazer", 2))
	falls := reconsidered(true, known, meetings.RevisedTurn{Turn: 2})
	s.fake.Respond(falls, falls)

	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": pieces, "number": 14}).AssertNoContent()
	if change := s.view().Revision; change.Status != models.RevisionFailed || change.Failure != string(aiwork.Invalid) {
		t.Errorf("change = %+v", change)
	}
}

func TestAnotherDayIsDecidedAgain(t *testing.T) {
	s := open(t, said("date", "Data", "Que dia?"), closing("2027-02-05"))
	s.answer(map[string]any{"date": "2027-02-05"}).AssertNoContent()
	s.answer(map[string]any{"way": "cut"}).AssertNoContent()
	s.asks(models.TurnClose, "Posso montar?")
	date := s.view().Topics[0].Turn.ID

	// Later there is time for all of it, so nothing has to be cut anymore.
	known := winter()
	known.Deadline = &meetings.Deadline{Date: "2027-03-05", Firm: true, FromTurn: 1}
	s.fake.Respond(reconsidered(true, known))
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": date, "date": "2027-03-05"}).AssertNoContent()
	change := s.view().Revision
	if change.Short || len(change.Later) != 1 || change.Later[0].Keeps || *change.Line.Slack != 5 {
		t.Fatalf("change = %+v, line %+v", change, change.Line)
	}
	s.client.PutJSON(s.path("revisions", change.ID), nil).AssertNoContent()
	turn := s.asks(models.TurnClose, "Posso montar?")
	if turn.Summary[0].Date != day(2027, 3, 5) || len(s.view().Stages) != 7 {
		t.Errorf("closing = %+v", turn.Summary)
	}

	// And back to a day that is too soon.
	s.fake.Respond(reconsidered(true, winter()))
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": date, "date": "2027-02-05"}).AssertNoContent()
	if change = s.view().Revision; !change.Short {
		t.Fatalf("change = %+v", change)
	}
	s.client.PutJSON(s.path("revisions", change.ID), nil).AssertNoContent()
	s.asks(models.TurnDeadline, "Mudamos o tamanho ou a data?")
}

func TestTheGoalCanBeCorrectedAtTheClosing(t *testing.T) {
	s := open(t, closing("2027-03-05"))
	s.fake.Respond(reconsidered(true, closing("2027-03-05").Understanding))

	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": 0, "text": "É a coleção de verão"}).AssertNoContent()
	s.client.PutJSON(s.path("revisions", s.view().Revision.ID), nil).AssertNoContent()
	s.say(closing("2027-03-05"))
	s.answer(map[string]any{"text": "E tem desfile."}).AssertNoContent()
	if last := s.fake.Requests()[2].LastUserText(); !strings.Contains(last, `<data name="goal_corrections">["É a coleção de verão"]</data>`) {
		t.Errorf("the correction is not told: %s", last)
	}
}

func TestOnlySpeechIsSentBeforeItIsChecked(t *testing.T) {
	s := scenery(t)
	sent := broadcasttest.New(s.client)
	s.say(said("number", "Peças", "Quantas?", func(reply *meetings.Reply) { reply.Speech = "Sobram {slack} até lá."; until("2027-03-01", 0)(reply) }))
	s.start()

	for _, message := range sent.Broadcasts() {
		text := fmt.Sprintf("%+v", message)
		for _, secret := range []string{"Quantas?", "{slack", "peças", "Lista"} {
			if strings.Contains(text, secret) {
				t.Errorf("%s was sent: %s", secret, text)
			}
		}
	}
	if s.view().Turn.Speech != "Sobram 1 dia útil até lá." {
		t.Errorf("speech = %q", s.view().Turn.Speech)
	}
	s.client.GetJSON("/meetings/0").AssertStatus(http.StatusNotFound)
}

func TestAChangeShowsTheDecidedDayOnce(t *testing.T) {
	s := open(t, said("number", "Peças", "Quantas?"), said("date", "Data", "Que dia?"), closing("2027-02-05"))
	s.answer(map[string]any{"number": 24}).AssertNoContent()
	s.answer(map[string]any{"date": "2027-02-05"}).AssertNoContent()
	s.answer(map[string]any{"way": "cut"}).AssertNoContent()
	s.asks(models.TurnClose, "Posso montar?")
	s.fake.Respond(reconsidered(true, closing("2027-02-05").Understanding,
		meetings.RevisedTurn{Turn: 2, Keeps: true}, meetings.RevisedTurn{Turn: 3, Keeps: true}))

	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": s.view().Topics[0].Turn.ID, "number": 14}).AssertNoContent()

	if later := s.view().Revision.Later; len(later) != 1 || later[0].Kind != models.TurnDeadline || !later[0].Keeps {
		t.Errorf("later = %+v", later)
	}
}
