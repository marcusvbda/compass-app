package meetings

import (
	"encoding/json/v2"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"go.laravel.com/ai"

	"app/aiscript"
	"app/models"
	"app/prompts"
)

// Scripts lead a whole meeting without a provider, for a developer without a key
// and for the end-to-end tests. They read only what a model would be given, and
// what they answer passes the same checks.
var Scripts = []aiscript.Script{scriptedMessage, scriptedTurn, scriptedRevision, scriptedPlan}

// The words that take a scripted meeting somewhere else. Anything can be said in
// place of them: they only make each screen reachable.
const (
	// scriptVague makes the goal one that could mean many things.
	scriptVague = "melhorar"
	// scriptFronts splits the project in two, in the goal or in an answer.
	scriptFronts = "duas frentes"
	// scriptApproval adds a question of yes or no.
	scriptApproval = "aprova"
	// scriptMuch makes the plan take longer than its stages did, in the goal.
	scriptMuch = "muito trabalho"
	// scriptAway puts the person with the last task that can slip on holiday, in a
	// change to the plan. scriptLonger makes the longest task longer.
	scriptAway   = "férias"
	scriptLonger = "mais tempo"
)

func scripted(request ai.TextRequest, layer prompts.Layer) (given briefing, known bool) {
	if !strings.Contains(request.Instructions, strings.TrimSpace(layer.Text)) {
		return given, false
	}
	for _, message := range request.Messages {
		if message.Role != ai.RoleUser {
			continue
		}
		for _, block := range dataBlock.FindAllStringSubmatch(message.Text(), -1) {
			if target := given.field(block[1]); target != nil {
				// A block that it cannot read stays empty, as one that is not there.
				_ = json.Unmarshal([]byte(block[2]), target)
			}
		}
	}

	return given, true
}

var dataBlock = regexp.MustCompile(`<data name="([a-z_]+)">(.*?)</data>`)

// briefing is what the message of the meeting says.
type briefing struct {
	message, goal string
	corrections   []string
	history       []past
	later         []past
	// The rest is only in the message of the plan.
	time    timing
	known   models.MeetingState
	team    []teammate
	plan    *plannedWork
	request string
}

func (b *briefing) field(name string) any {
	return map[string]any{
		"message": &b.message, "goal": &b.goal, "goal_corrections": &b.corrections, "history": &b.history, "later_turns": &b.later,
		"time": &b.time, "known": &b.known, "team": &b.team, "plan": &b.plan, "request": &b.request,
	}[name]
}

// said returns the answer about a subject, or nil.
func (b briefing) said(topic string) *past {
	at := slices.IndexFunc(b.history, func(turn past) bool { return turn.Topic == topic })
	if at < 0 {
		return nil
	}

	return &b.history[at]
}

func (b briefing) mentions(words string) bool {
	everything := append([]string{b.goal}, b.corrections...)
	for _, turn := range b.history {
		everything = append(everything, turn.Answer)
	}

	return strings.Contains(strings.ToLower(strings.Join(everything, "\n")), words)
}

func scriptedMessage(request ai.TextRequest) (any, bool) {
	given, known := scripted(request, classify)
	message := strings.ToLower(given.message)
	wants := slices.ContainsFunc([]string{"quero", "preciso", "vamos"}, func(word string) bool { return strings.Contains(message, word) })

	return Understood{Goal: wants && !strings.Contains(message, "?")}, known
}

// The subjects of a scripted meeting.
const (
	topicResult   = "Resultado"
	topicSize     = "Tamanho"
	topicMaterial = "Material"
	topicFronts   = "Divisão"
	topicDate     = "Data"
	topicPerson   = "Pessoa"
	topicApproval = "Aprovação"
)

func scriptedTurn(request ai.TextRequest) (any, bool) {
	given, known := scripted(request, conduct)
	if !known {
		return nil, false
	}
	reply := Reply{Speech: "Entendi.", Understanding: given.understanding()}
	if len(given.history) == 0 {
		reply.Speech = "Gostei da ideia. Vou entender o que falta."
	}
	items, missing := given.amounts()
	switch {
	case given.mentions(scriptVague) && given.said(topicResult) == nil:
		reply.Kind, reply.Topic = string(models.TurnOptions), topicResult
		reply.Speech, reply.Question = "Melhorar pode ser muita coisa.", "O que estaria diferente se desse certo?"
		reply.Options = []Option{
			{
				Label: "Mais gente comprando", Measure: "Pedidos por mês", Consequence: "O plano busca clientes.",
				Goal: "Quero ir de {from} para {to} pedidos por mês.", GoalUnknown: "Quero ter mais pedidos por mês.",
			},
			{Label: "Menos trabalho repetido", Consequence: "O plano muda como vocês trabalham.", Goal: "Quero gastar menos tempo com o que se repete."},
			{Label: "Postar toda semana", Consequence: "Isso se repete e não acaba: é uma rotina, e não um projeto.", Routine: true},
		}
	case given.said(topicSize) == nil:
		reply.Kind, reply.Topic, reply.Question = string(models.TurnNumber), topicSize, "Quantos itens entram nisso?"
		reply.OpenQuestion = "O que entra nisso?"
		reply.Number = &Amount{Unit: "itens", Min: 1, Max: 200, Suggested: 20}
	case given.said(topicMaterial) == nil:
		reply.Kind, reply.Topic, reply.Question = string(models.TurnOptions), topicMaterial, "Como está o material?"
		reply.Options = []Option{
			{Label: "Já está pronto", Consequence: "Pulo essa parte e ganho tempo."},
			{
				Label: "Falta uma parte", Consequence: "Só o que falta entra no plano.",
				Amount: &Amount{Label: "Quantos faltam?", Unit: "itens", Min: 1, Max: max(items, 2), Suggested: max(items/2, 1)},
			},
			{Label: "Vai começar do zero", Consequence: "É a parte que mais pesa no prazo."},
		}
	case given.mentions(scriptFronts) && given.said(topicFronts) == nil:
		reply.Kind, reply.Topic, reply.Submit = string(models.TurnSplit), topicFronts, "Dividir assim"
		reply.Speech, reply.Question = "Isso muda o caminho: agora são dois.", "Quanto vai para cada lado?"
		reply.Split = &Halves{
			Total: max(items, 2), Unit: "itens", Left: "loja", Right: "site", Suggested: max(items, 2) / 2,
			Alternatives: []string{"Tudo nos dois lados", "Ainda não sei"},
		}
	case missing > 0 && given.said(topicPerson) == nil:
		reply.Kind, reply.Topic, reply.Question = string(models.TurnPerson), topicPerson, "Quem cuida do material?"
	case given.said(topicDate) == nil:
		reply.Kind, reply.Topic, reply.Question = string(models.TurnDate), topicDate, "Que dia isso precisa estar pronto?"
		reply.Speech = "Pela minha conta, dá para terminar em {first_date}."
	case given.mentions(scriptApproval) && given.said(topicApproval) == nil:
		reply.Kind, reply.Topic, reply.Question = string(models.TurnYesNo), topicApproval, "Alguém aprova antes de sair?"
	default:
		reply.Kind, reply.Speech, reply.Question = string(models.TurnClose), "Fechou, tenho tudo o que preciso.", "Posso montar o planejamento?"
	}

	return reply, true
}

func scriptedRevision(request ai.TextRequest) (any, bool) {
	given, known := scripted(request, reconsider)
	if !known {
		return nil, false
	}
	_, missing := given.amounts()
	revised := Revised{Speech: "Certo, refiz a conta.", Question: "Troco por isso?", CurrentHolds: true}
	for _, turn := range given.later {
		stands := turn.Topic != topicPerson || missing > 0
		if turn.Answer == "" {
			revised.CurrentHolds = stands

			continue
		}
		verdict := RevisedTurn{Turn: turn.Turn, Keeps: stands}
		if !stands {
			verdict.Note = "Não precisa mais"
			given.history = slices.DeleteFunc(given.history, func(other past) bool { return other.Turn == turn.Turn })
		}
		revised.Turns = append(revised.Turns, verdict)
	}
	revised.Understanding = given.understanding()

	return revised, true
}

var firstNumber = regexp.MustCompile(`\d+`)

func numberIn(text string, otherwise int) int {
	number, err := strconv.Atoi(firstNumber.FindString(text))
	if err != nil || number < 1 || number > 1000 {
		return otherwise
	}

	return number
}

// amounts returns how many items there are, and how many are still to be made.
func (b briefing) amounts() (items, missing int) {
	items = 20
	if size := b.said(topicSize); size != nil {
		items = numberIn(size.Answer, items)
	}
	missing = max(items/2, 1)
	if material := b.said(topicMaterial); material != nil {
		switch {
		case strings.Contains(material.Answer, "pronto"):
			missing = 0
		case strings.Contains(material.Answer, "zero"):
			missing = items
		default:
			missing = numberIn(material.Answer, missing)
		}
	}

	return items, missing
}

func (b briefing) understanding() Understanding {
	items, missing := b.amounts()
	words := strings.Fields(strings.Trim(b.goal, " ."))
	known := Understanding{
		Title: shortened(strings.Join(words, " "), 60),
		Facts: []Fact{{Key: "goal", Label: "O quê", Text: shortened(b.goal, 60), State: string(models.FactConfirmed)}},
		Stages: []Stage{
			{Key: "define", Name: "Definir", Milestone: "Lista fechada", Days: 3, Settled: b.said(topicSize) != nil},
			{Key: "texts", Name: "Textos", Milestone: "Textos prontos", Days: 4, After: []string{"define"}},
		},
		MoveConsequence: "Fica tudo dentro, e o resultado chega mais tarde.",
		Understood:      understoodIn(words),
	}
	if b.mentions(scriptVague) && b.said(topicResult) == nil {
		known.Unclear = scriptVague
	}
	confirm := func(key, label string, turn *past) {
		known.Facts = append(known.Facts, Fact{
			Key: key, Label: label, Text: shortened(turn.Answer, 60), State: string(models.FactConfirmed), FromTurn: turn.Turn,
		})
	}
	open := func(key, label string) {
		known.Facts = append(known.Facts, Fact{Key: key, Label: label, Text: label, State: string(models.FactOpen)})
	}
	for _, subject := range []struct{ key, topic string }{
		{"result", topicResult}, {"size", topicSize}, {"material", topicMaterial}, {"fronts", topicFronts},
		{"person", topicPerson}, {"approval", topicApproval},
	} {
		if turn := b.said(subject.topic); turn != nil {
			confirm(subject.key, subject.topic, turn)
		}
	}
	if b.said(topicMaterial) == nil && b.said(topicSize) != nil {
		open("material", topicMaterial)
	}

	before := "define"
	if missing > 0 {
		material := Stage{
			Key: "material", Name: "Material", Milestone: "Material pronto", Days: min((missing+1)/2, 60), After: []string{"define"},
			Settled: b.said(topicPerson) != nil,
		}
		if half := material.Days / 2; half > 0 {
			material.ReducedDays = &half
			known.Cut = &Cut{
				Title: "Metade agora, no mesmo dia", Consequence: "A outra metade do material entra depois, sem segurar o resto.", Submit: "Fazer com metade",
			}
		}
		if person := b.said(topicPerson); person != nil && person.Member != nil {
			material.Person = *person.Member
		}
		known.Stages = append(known.Stages, material,
			Stage{Key: "review", Name: "Revisar", Milestone: "Material revisado", Days: 2, After: []string{"material"}})
		before = "review"
	}
	if b.mentions(scriptFronts) {
		known.Stages = append(known.Stages,
			Stage{Key: "store", Name: "Loja", Milestone: "Loja pronta", Days: 5, After: []string{before}, Path: "Loja"},
			Stage{Key: "site", Name: "Site", Milestone: "Site pronto", Days: 8, After: []string{before}, Path: "Site"},
			Stage{Key: "launch", Name: "Publicar", Milestone: "Tudo no ar", Days: 2, After: []string{"store", "site"}})
	} else {
		known.Stages = append(known.Stages,
			Stage{Key: "build", Name: "Montar", Milestone: "Tudo montado", Days: min(6+items/10, 60), After: []string{before}},
			Stage{Key: "launch", Name: "Publicar", Milestone: "Tudo no ar", Days: 2, After: []string{"build"}})
	}
	if day := b.said(topicDate); day != nil {
		known.Deadline = &Deadline{Label: "Entrega", FromTurn: day.Turn}
		if day.Date != nil {
			known.Deadline.Date, known.Deadline.Firm = day.Date.String(), true
		} else {
			known.Deadline.Said = shortened(day.Answer, 32)
		}
	}

	return known
}

func scriptedPlan(request ai.TextRequest) (any, bool) {
	given, known := scripted(request, draw)
	if !known {
		return nil, false
	}
	if given.plan != nil {
		return given.changed(), true
	}
	draft := Draft{Speech: "Montei com quem está na equipe.", MoveConsequence: given.known.MoveConsequence}
	if cut := given.known.Cut; cut != nil {
		draft.Cut = &Cut{Title: cut.Title, Consequence: cut.Consequence, Submit: cut.Submit}
	}
	for i, stage := range given.known.Stages {
		task := DraftTask{
			Key: stage.Key, Title: stage.Name, Details: "Acaba em: " + stage.Milestone + ".", Days: stage.Days, After: stage.After,
			Person: stage.Person, ReducedDays: stage.Reduced, Milestone: stage.Key,
		}
		if len(given.team) > 0 && task.Person == 0 {
			task.Person = given.team[i%len(given.team)].Member
		}
		if given.mentions(scriptMuch) && stage.Key == "build" {
			task.Days *= 3
			task.ReducedDays = new(stage.Days)
			draft.Cut = &Cut{Title: "Montar só o principal", Consequence: "O resto é montado depois da entrega.", Submit: "Fazer o principal"}
		}
		draft.Tasks = append(draft.Tasks, task)
	}

	return draft, true
}

// changed answers a request for a change to the plan.
func (b briefing) changed() Draft {
	draft := Draft{Speech: "Mudei só o que você pediu."}
	if cut := b.plan.Cut; cut != nil {
		draft.Cut = &Cut{Title: cut.Title, Consequence: cut.Consequence, Submit: cut.Submit}
	}
	for _, absence := range b.plan.Absences {
		draft.Absences = append(draft.Absences, DraftAbsence{
			Person: absence.Person, From: absence.From.String(), To: absence.To.String(), Reason: absence.Reason,
		})
	}
	loosest, longest := 0, 0
	for i, task := range b.plan.Tasks {
		draft.Tasks = append(draft.Tasks, DraftTask{
			Key: task.Key, Title: task.Title, Details: task.Details, Days: task.Days, After: task.After, Person: task.Person,
			ReducedDays: task.Reduced, ReducedTitle: task.ReducedTitle, Milestone: task.Milestone,
		})
		if task.Slack > b.plan.Tasks[loosest].Slack {
			loosest = i
		}
		if task.Days > b.plan.Tasks[longest].Days {
			longest = i
		}
	}
	switch words := strings.ToLower(b.request); {
	case strings.Contains(words, scriptAway):
		away := b.plan.Tasks[loosest]
		draft.Absences = append(draft.Absences, DraftAbsence{
			Person: away.Person, From: away.Start.String(), To: away.Start.AddDays(1).String(), Reason: "Férias",
		})
		draft.Speech = "O trabalho de quem sai começa na volta."
	case strings.Contains(words, scriptLonger):
		draft.Tasks[longest].Days += 10
		draft.Speech = "Dei mais tempo para a parte mais longa."
	case len(b.team) > 1:
		at := slices.IndexFunc(b.team, func(person teammate) bool { return person.Member == draft.Tasks[loosest].Person })
		draft.Tasks[loosest].Person = b.team[(at+1)%len(b.team)].Member
		draft.Speech = "Passei uma tarefa para outra pessoa."
	}

	return draft
}

func understoodIn(words []string) []string {
	if len(words) < 3 {
		return nil
	}

	return []string{strings.Join(words[1:3], " ")}
}
