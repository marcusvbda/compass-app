import type { Day } from '@/lib/day';

/** A project in the list, as `projects.Summary` sends it. */
export interface ProjectSummary {
    id: number;
    name: string;
    endsOn: Day;
    endLabel: string;
}

/** What has been loaded of the list so far. */
export interface ProjectPage {
    data: ProjectSummary[];
    /** Where the next page starts, or null at the end. */
    next_cursor: string | null;
}
