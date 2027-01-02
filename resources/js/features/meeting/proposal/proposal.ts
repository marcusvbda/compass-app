import type { SentAnswer } from '@/features/conversation/turn';
import type { Turn } from '@/features/meeting/meeting';
import type { Day, Stretch } from '@/lib/day';

/** The plan as `meetings.PlanView` sends it. Its dates and what cannot slip come from the server. */
export interface Proposal {
    id: number;
    /** Goes back with the approval. */
    seal: string;
    speech: string;
    /** What happens on the deadline. */
    label: string;
    start: Day;
    end: Day;
    deadline: Day;
    slack: number;
    /** The title of the longest of the tasks that cannot slip. */
    heaviest: string;
    people: ProposalPerson[];
    tasks: ProposalTask[];
    /** The keys of the tasks that wait for each other up to the end. */
    path: string[];
    closed: (Stretch & { name: string })[];
    absences: (Stretch & { person: number; reason: string; new: boolean })[];
    dropped: (Stretch & { key: string; title: string; person: number })[];
    change: { status: 'thinking' | 'ready' | 'failed'; failure?: string; request: SentAnswer } | null;
    /** The decision over a plan that does not fit its day. With it, the plan is not shown. */
    late: Turn | null;
    /** There is a plan to go back to. */
    kept: boolean;
}

/** Someone with work in the plan. 0 is nobody. */
export interface ProposalPerson {
    id: number;
    name: string;
    you: boolean;
    position: string;
    avatarColor: string | null;
    avatarUrl: string | null;
}

export interface ProposalTask extends Stretch {
    key: string;
    title: string;
    details: string;
    person: number;
    days: number;
    slack: number;
    critical: boolean;
    /** Not as it was in the plan before. */
    changed: boolean;
    /** When it was, if the days are what changed. */
    before: Stretch | null;
}

/** Whether what is on the screen is a change, to be told from what stays. */
export const isChange = (plan: Proposal) =>
    plan.change !== null && (plan.dropped.length > 0 || plan.tasks.some((task) => task.changed));
