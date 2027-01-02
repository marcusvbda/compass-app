import type { Day } from '@/lib/day';

/** Who does a task, as `projects.PersonView` sends them. */
export interface Person {
    id: number;
    name: string;
    you: boolean;
    avatarColor: string | null;
    avatarUrl: string | null;
}

/** What someone does in a project. */
export interface Now {
    task: string;
    stage: 'running' | 'next' | 'over';
    /** When it starts, for the next one, and when it ends for any other. */
    day: Day;
    person: Person | null;
    /** It is shown because of its person, who was searched for. */
    found: boolean;
}

/** A project of the list, or a meeting that may become one, as `portfolio.Row` sends it. */
export interface ProjectRow {
    /** Tells a project from a meeting with the same ID. */
    key: string;
    id: number;
    name: string;
    section: 'yours' | 'coming' | 'past' | 'planning';
    /** Null for a meeting. */
    endsOn: Day | null;
    milestones: { name: string; day: Day }[];
    now: Now | null;
    /** Null for a project. */
    meeting: { status: 'thinking' | 'asking' | 'failed' | 'planned'; question: string } | null;
}

/** What has been loaded of the list so far. */
export interface ProjectPage {
    data: ProjectRow[];
    /** Where the next page starts, or null at the end. */
    next_cursor: string | null;
}

/** How many there are of each view. `total` ignores the search and the filters. */
export interface Counts {
    all: number;
    yours: number;
    planning: number;
    total: number;
}

/** The groups of the list, in order, without the empty ones. What is past its day is still on its way. */
export function groupsOf(rows: ProjectRow[]) {
    const names = ['yours', 'coming', 'planning'] as const;

    return names
        .map((name) => ({
            name,
            rows: rows.filter(({ section }) => (section === 'past' ? 'coming' : section) === name),
        }))
        .filter((group) => group.rows.length > 0);
}

/** The one that stands out: the first that needs the person, or the next to be delivered. */
export function featuredOf(rows: ProjectRow[]) {
    const first = rows[0];

    return first?.section === 'yours' || first?.section === 'coming' ? first.key : null;
}
