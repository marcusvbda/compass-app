# ADR 0009: From the plan to the board

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-02 |

## Context

A meeting ends with what a plan needs ([ADR 0008](0008-the-meeting.md)). Someone then has to see the work, its people, and its days, change what is wrong, and agree to it, before anything exists for the rest of the team. This records what the plan is, what an approval does, and what it makes.

## Decision

### The model proposes, the server dates

The maestro writes the tasks (30 at most), who does each, how many workdays each takes, and what each waits for. It never writes a date. `deadlines.Plan` places the tasks: nobody does two at once, works on a holiday, or works while away. What cannot slip comes out of the same count, and includes a task that waits only because its person is busy.

Finding the shortest plan is a problem without a fast exact answer, so the server takes the better of two simple rules. A plan can be a few days longer than the best one. It is never wrong about what it says.

The two sentences above the plan are the server's too: numbers and names in a phrase of the dictionary.

### Days are worked out when they are read

`meeting_plans` keeps tasks, durations, and people, and no dates. A plan left open for a week starts today, and the work of someone who left is nobody's.

- A plan that **does not fit** its day is never shown. The person sees the decision of the meeting instead: less work, another day, or durations corrected.
- An approval brings back a **seal** of what was on the screen. If the count made now differs, nothing is created, and the person sees the plan as it is and decides again.

### Every change is a version

A change is asked in the person's own words. The maestro answers with the whole plan, the server compares it with the one before, and the screen shows only what differs. Nothing changes until it is accepted, and every version stays. An absence belongs to the version that mentions it, because nothing keeps absences yet.

### Approving

One transaction checks the role, the people, and the seal, and creates the project, its columns, its tasks, and what they wait for. The meeting is locked meanwhile, and the database allows one project for each meeting, so approving twice returns the same one. Rejecting ends the meeting and creates nothing. Both are audited, with the record in `audit_events.record_id`.

### The project

The domain is `projects`. A project has its columns, copied from the workspace's when it starts: changing the workspace's Kanban later does not move work in progress. There is no separate board, because a project has exactly one.

- A task is someone's through `workspace_members`. Removing them leaves it with nobody, and does not delete it.
- Whoever runs the workspace sees every project. An operator sees those in which they have a task, and in them their own tasks or all, as `task_visibility` says. Anything else is a `404`.

### The list of projects

`portfolio` builds the page: the projects and the person's open meetings, in one list. It is one SQL query whatever the number of projects, because the builder cannot join two kinds of row and pick one task for each.

- **What happens now** is the open task that has started and whose last day has not passed, the first to end when there are many. Without one, it is the next to start, or the last that ended. Nothing can be delivered yet, so a date is all that is known, and the page says no more than that: no progress and no delay.
- **The milestones** are those of the meeting. The maestro says which one each task leads to, and the server dates it by the last of them when the plan is approved (`project_milestones`).
- **The order** is a cursor of group, rank, and ID. It carries the day it was decided on, so midnight moves nothing for who is reading.
- **The search** compares text without case or accents and without `LIKE`, so nothing typed is special. It reads every project of the workspace: an index would need the accents taken out in a column, and a thousand projects answer far below the budget without it.
- **Who sees what** is part of every query, the counts included. Whoever sees only their own tasks cannot search or filter by a colleague, and the answer does not tell that there is one.
- The scale of time is drawn by the browser, from the day the server says it is in the workspace.

An approval broadcasts `ProjectsChanged`, without saying which project, to those who run the workspace and to the operators who work in it. Each page reads its own list again.

## Consequences

- **The board only shows.** Moving, delivering, and reviewing a task are in the [registry of unfinished items](../ai/frontend.md#what-is-not-implemented-yet), with no column in the database until they are built.
- **The maestro's first words on a board** live in the page that approved the plan. Opening the address again shows a board like any other.
- **Weekends are not drawn** in the plan, and a year of work scrolls sideways inside its own box.
- **A plan depends on guesses** as much as the meeting does. `maestro:rehearse` draws the plans too.
