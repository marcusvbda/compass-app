# ADR 0008: The meeting

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |

## Context

Whoever runs a workspace states a goal, and the maestro asks what is missing before it plans. A conversation with a model can go on forever, promise what it cannot count, and lose what was said. This records how the meeting avoids the three. [ADR 0007](0007-maestro-foundation.md) has what is under it.

## Decision

The domain is `meetings`. A meeting belongs to the person who started it: anyone else gets a `404`.

### One question at a time, and a number of them

The model answers each turn with one question in one of a few shapes: a number, options, a day, a person, a split, yes or no, or free text. The server builds the control from the shape, so the model never writes an interface, and every control has "another answer".

A meeting saves, when it starts, how many questions it may have (`AI_MEETING_QUESTIONS`, 10 by default). The server counts them and tells the model what is left. At zero, it turns whatever the model said into the closing. Going back and deciding about a day do not count. The person is never told a total, because there is none: the maestro stops when it knows enough.

### Facts and milestones

With each turn, the model says all it understood: facts, each tied to the answer it came from, and **stages**, each with a duration, what it waits for, and the milestone it ends in. The screen shows facts and milestones only. Tasks, with people and dates, exist after the plan is approved, and showing them earlier would look like a promise.

### The server does the arithmetic

`deadlines` counts everything from the stages. The model's text cannot contain a count of days: it writes a placeholder such as `{slack}`, and the server fills it in. An answer with a count of its own is refused and asked for again.

- A day **fits**, fits **only without a part** the model proposed to leave for later, or **does not fit**.
- A day that does not fit opens a decision the server writes, with the ways out that fit. The model is not asked.
- Durations are estimates, and the screen says so wherever a count comes from them. The person corrects any of them, and a correction outlives what the model says later.

### Going back

A change to an earlier answer is worked out first, and made only after the person sees what stays, what falls, and what happens to the day. What falls is superseded, and never deleted. A change of day makes the decisions about the old one again.

### A page that owns nothing

The meeting is a live prop, and the events say only that something changed. The speech is sent as it arrives, for the eyes alone, and is replaced by the turn the server checked. Two tabs cannot answer the same turn: each change locks the meeting, and the second one is told that it moved on.

## Consequences

- **Plans depend on estimates of a model.** What is shown is a count over guesses until someone corrects them.
- **The cut is the model's idea.** Without one, a day that is too soon can only be moved.
- **A meeting that lost its worker** is shown as failed after about 11 minutes, and can be tried again.
- **Tests and development run on a script** (`meetings/script.go`), which cannot tell whether a prompt is good. `maestro:rehearse` plays real cases, up to their plan, with the real provider, outside CI, for whoever changes a prompt.
