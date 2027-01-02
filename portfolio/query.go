package portfolio

import (
	"context"
	"fmt"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/pagination"

	"app/kanban"
	"app/models"
)

// query is SQL with its values, in the order they appear. The list is one query
// whatever the number of projects, which the builder cannot write: it joins two
// kinds of row and picks one task for each.
type query struct {
	sql    strings.Builder
	values []any
}

func (q *query) add(sql string, values ...any) *query {
	q.sql.WriteString(sql)
	q.sql.WriteByte('\n')
	q.values = append(q.values, values...)

	return q
}

func (q *query) text() string { return q.sql.String() }

// folded is a text without case or accents, as the search compares it. NFD takes
// the accents apart from their letters.
func folded(text string) string {
	return `regexp_replace(normalize(lower(` + text + `), NFD), U&'[\0300-\036F]', '', 'g')`
}

// matches compares without LIKE, so that no character typed is special.
func matches(text string) string {
	return `strpos(` + folded(text) + `, ` + folded(`?::text`) + `) > 0`
}

// row is a line of the list as the database returns it.
type row struct {
	Meeting bool
	ID      int64
	Name    string
	EndsOn  *date.Date
	Status  string
	Section int64
	Rank    int64
	Found   bool
	// The rest is of the task, and nil when there is none to show.
	Task     *string
	Stage    *int
	Day      *date.Date
	MemberID *int64
}

// place is a point of the list: a row, and the day the order was decided on.
type place struct {
	section, rank, id int64
	today             date.Date
}

func (r row) place(today date.Date) place { return place{r.Section, r.Rank, r.ID, today} }

func (p place) cursor() pagination.Cursor {
	return pagination.Cursor{Values: map[string]any{
		"section": p.section, "rank": p.rank, "id": p.id, "today": p.today.String(),
	}}
}

// placeOf reads a cursor. One that is not of this list, or too old, is the start.
func placeOf(cursor pagination.Cursor, today date.Date) place {
	start := place{section: -1, today: today}
	section, hasSection := cursor.Values["section"].(int64)
	rank, hasRank := cursor.Values["rank"].(int64)
	id, hasID := cursor.Values["id"].(int64)
	text, _ := cursor.Values["today"].(string)
	day, err := date.Parse(text)
	if !hasSection || !hasRank || !hasID || err != nil || day.After(today) || day.Before(today.AddDays(-1)) {
		return start
	}

	return place{section, rank, id, day}
}

// open is the tasks of the project p that are not done and that the person may see.
func (d *Desk) open(q *query) {
	q.add(`from tasks t join project_columns c on c.id = t.column_id
		where t.workspace_id = p.workspace_id and t.project_id = p.id and c.place <> ?`, kanban.PlaceDone)
	if d.own {
		q.add(`and t.member_id = ?`, d.member)
	}
}

// seen is the projects the person may see: every one for who runs the workspace,
// and for anyone else those in which they have a task.
func (d *Desk) seen(q *query) {
	q.add(`from projects p where p.workspace_id = ?`, d.by.WorkspaceID)
	if !d.by.Role.Manages() {
		q.add(`and exists (select 1 from tasks mine where mine.workspace_id = p.workspace_id
			and mine.project_id = p.id and mine.member_id = ?)`, d.member)
	}
}

// matching starts a query with two tables: who was searched for, and the projects
// that are left, each with the day by which it needs the person.
func (d *Desk) matching(today date.Date) *query {
	q := new(query)
	search := d.filters.Search
	q.add(`with people as (
		select m.id from workspace_members m join users u on u.id = m.user_id where m.workspace_id = ? and`, d.by.WorkspaceID)
	if search == "" {
		q.add(`false`)
	} else {
		q.add(matches(`u.name`), search)
	}
	q.add(`), matching as (select p.id, p.workspace_id, p.name, p.ends_on,`)
	if search == "" {
		q.add(`true as named,`)
	} else {
		q.add(matches(`p.name`)+` as named,`, search)
	}
	q.add(`(select min(t.ends_on)`)
	d.open(q)
	q.add(`and t.member_id = ? and t.starts_on <= ?::date and t.ends_on >= ?::date) as due`, d.member, today, today)
	d.seen(q)
	if search != "" {
		q.add(`and (`+matches(`p.name`)+` or exists (select 1`, search)
		d.open(q)
		q.add(`and t.member_id in (select id from people)))`)
	}
	if d.filters.Person != 0 {
		q.add(`and exists (select 1`)
		d.open(q)
		q.add(`and t.member_id = ?)`, d.filters.Person)
	}

	return q.add(`)`)
}

// title is what a meeting is called: what the maestro understood, or the goal.
const title = `left(coalesce(nullif(title, ''), goal), 120)`

// planning is the person's meetings that did not end. Nobody works in one yet, so
// it is not found by a person.
func (d *Desk) planning(q *query, filtered bool) {
	q.add(`from meetings where workspace_id = ? and user_id = ? and status in (?, ?, ?, ?)`, d.by.WorkspaceID, d.by.UserID,
		models.OpenMeetings[0], models.OpenMeetings[1], models.OpenMeetings[2], models.OpenMeetings[3])
	if !d.by.Role.Manages() || filtered && d.filters.Person != 0 {
		q.add(`and false`)
	}
	if filtered && d.filters.Search != "" {
		q.add(`and `+matches(title), d.filters.Search)
	}
}

// find returns the rows that come after a place, each with the task that says what
// happens in it now.
func (d *Desk) find(ctx context.Context, from place, limit int) ([]row, error) {
	today := from.today
	q := d.matching(today)
	first := featured
	if d.filters.View == ViewYours {
		first = 1 << 30
	}
	q.add(`, placed as (select *, case when due is not null and nth <= ? then 0 when ends_on >= ?::date then 1 else 2 end as section
		from (select *, row_number() over (order by due, id) as nth from matching) numbered`, first, today)
	switch d.filters.View {
	case ViewYours:
		q.add(`where due is not null`)
	case ViewPlanning:
		q.add(`where false`)
	}
	q.add(`), listed as (
		select false as meeting, id, name, ends_on, '' as status, named, section,
			(case section when 0 then due - ?::date when 1 then ends_on - ?::date else ?::date - ends_on end)::bigint as rank
		from placed
		union all
		select true, id, `+title+`, null, status, true, 3, -id`, today, today, today)
	d.planning(q, true)
	if d.filters.View == ViewYours {
		q.add(`and false`)
	}
	q.add(`), page as (select * from listed where (section, rank, id) > (?::int, ?::bigint, ?::bigint)
		order by section, rank, id limit ?)`, from.section, from.rank, from.id, limit)

	// Who was searched for comes before who was filtered, and both before the person.
	q.add(`select p.meeting, p.id, p.name, p.ends_on, p.status, p.section, p.rank, now.title as task, now.stage,
			case when now.stage = 1 then now.starts_on else now.ends_on end as day, now.member_id, not p.named or ?::bigint <> 0 as found
		from (select *, ?::bigint as workspace_id from page) p
		left join lateral (select t.id, t.title, t.starts_on, t.ends_on, t.member_id,
			case when t.starts_on > ?::date then 1 when t.ends_on < ?::date then 2 else 0 end as stage`,
		d.filters.Person, d.by.WorkspaceID, today, today)
	d.open(q)
	q.add(`and not p.meeting and case when not p.named then t.member_id in (select id from people)
				when ?::bigint <> 0 then t.member_id = ?::bigint
				when p.section = 0 then t.member_id = ?::bigint
				else true end
			order by stage, case when t.starts_on > ?::date then t.starts_on - ?::date when t.ends_on < ?::date then ?::date - t.ends_on
				else t.ends_on - ?::date end, t.id
			limit 1) now on true
		order by p.section, p.rank, p.id`, d.filters.Person, d.filters.Person, d.member, today, today, today, today, today)

	found, err := db.Select[row](ctx, q.text(), q.values...)
	if err != nil {
		return nil, fmt.Errorf("list the projects: %w", err)
	}

	return found, nil
}

func (d *Desk) counting() *query {
	q := d.matching(d.today).add(`, planned as (select count(*) as matched`)
	d.planning(q, true)
	q.add(`), everything as (select (select count(*)`)
	d.seen(q)
	q.add(`) + (select count(*)`)
	d.planning(q, false)

	return q.add(`) as total)
		select count(matching.id) + (select matched from planned) as "all", count(matching.due) as yours,
			(select matched from planned) as planning, (select total from everything) as total
		from matching`)
}

func (d *Desk) working() *query {
	q := new(query).add(`select m.id from workspace_members m join users u on u.id = m.user_id
		where m.workspace_id = ? and exists (select 1`, d.by.WorkspaceID)
	d.seen(q)
	q.add(`and exists (select 1`)
	d.open(q)

	return q.add(`and t.member_id = m.id)) order by ` + folded(`u.name`) + `, m.id`)
}
