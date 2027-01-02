package feature_test

import (
	"testing"

	"go.laravel.com/laraveltest"

	"app/aiscript"
	"app/models"
	"app/tests"
)

// scripted is a scene led by the script that developers and the end-to-end
// tests use, which has to pass the same checks as a model.
func scripted(t *testing.T, goal string) *scene {
	t.Helper()
	client := tests.New(t, laraveltest.Env(map[string]string{"AI_PROVIDER": aiscript.Name}))
	client.TravelTo(monday)
	person, workspace := member(t, client, models.RoleOwner)
	s := &scene{T: t, client: client.ActingAs(&person), person: person, workspace: workspace}
	s.id = client.ActingAs(&person).PostJSON("/meetings", meetingOf(goal, anotherKey)).AssertOK().JSON[map[string]int64]()["meeting"]

	return s
}

func (s *scene) expects(kind models.TurnKind) {
	s.Helper()
	view := s.view()
	if view.Status != models.MeetingAsking || view.Turn == nil || view.Turn.Kind != kind {
		s.Fatalf("status %q (%s), turn %+v; want %s", view.Status, view.Failure, view.Turn, kind)
	}
}

func TestTheScriptLeadsAWholeMeeting(t *testing.T) {
	s := scripted(t, "Quero reformar a loja da praia.")
	s.expects(models.TurnNumber)
	s.answer(map[string]any{"number": 24}).AssertNoContent()
	s.expects(models.TurnOptions)
	s.answer(map[string]any{"option": 1, "number": 10}).AssertNoContent()
	s.expects(models.TurnPerson)
	s.answer(map[string]any{"person": s.view().Turn.People[0].ID}).AssertNoContent()
	s.expects(models.TurnDate)
	s.answer(map[string]any{"date": "2027-01-27"}).AssertNoContent()
	s.expects(models.TurnDeadline)
	if ways := s.view().Turn.Shortage.Ways; len(ways) != 2 {
		t.Errorf("ways = %+v", ways)
	}
	s.answer(map[string]any{"way": "cut"}).AssertNoContent()
	s.expects(models.TurnClose)

	// Changing the material to ready drops the question of who makes it.
	options := s.view().Topics[1].Turn.ID
	s.client.PostJSON(s.path("revisions"), map[string]any{"turn": options, "option": 0}).AssertNoContent()
	revision := s.view().Revision
	if revision == nil || revision.Status != models.RevisionReady || revision.Later[0].Keeps || !revision.Later[1].Keeps {
		t.Fatalf("revision = %+v", revision)
	}
	s.client.PutJSON(s.path("revisions", revision.ID), nil).AssertNoContent()
	s.expects(models.TurnClose)
}

func TestTheScriptReachesEveryShapeOfAnswer(t *testing.T) {
	s := scripted(t, "Quero melhorar as vendas em duas frentes.")
	s.expects(models.TurnOptions)
	s.answer(map[string]any{"option": 0, "from": 40, "to": 80}).AssertNoContent()
	s.expects(models.TurnNumber)
	s.answer(map[string]any{"number": 24}).AssertNoContent()
	s.expects(models.TurnOptions)
	s.answer(map[string]any{"text": "Já está pronto, e o dono aprova tudo", "spoken": true}).AssertNoContent()
	s.expects(models.TurnSplit)
	s.answer(map[string]any{"number": 14}).AssertNoContent()
	s.expects(models.TurnDate)
	s.answer(map[string]any{"date": "2027-06-30"}).AssertNoContent()
	s.expects(models.TurnYesNo)
	s.answer(map[string]any{"yes": true}).AssertNoContent()
	s.expects(models.TurnClose)
}

func TestTheScriptTellsAGoalFromAQuestion(t *testing.T) {
	s := scripted(t, "Quero reformar a loja.")
	for _, test := range []struct {
		message, key string
		opens        bool
	}{
		{"Quero abrir uma loja", "5e0f6a3c-6f0e-4c43-9d53-0d6f3a5f1a03", true},
		{"Como vai a campanha?", "5e0f6a3c-6f0e-4c43-9d53-0d6f3a5f1a04", false},
	} {
		heard := s.client.PostJSON("/maestro/messages", map[string]any{"message": test.message, "creation_key": test.key}).
			AssertOK().JSON[map[string]*int64]()
		if (heard["meeting"] != nil) != test.opens {
			t.Errorf("%q opened %v", test.message, heard["meeting"])
		}
	}
}
