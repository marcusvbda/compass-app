/** What decides the words of the home, and never its layout. */
export type HomeRole = 'owner' | 'operator';

/** Something that waits for the person, in the maestro's words. */
export interface PendingItem {
    id: string;
    title: string;
    detail: string;
}

/** Something of the person's day. */
export interface DayEntry {
    id: string;
    /** When it happened or is due, in ISO 8601. */
    at: string;
    /** Who it is up to. Only someone else needs a name: the screen knows the other two. */
    by: { kind: 'maestro' } | { kind: 'you' } | { kind: 'person'; name: string };
    text: string;
    done: boolean;
}

/** What the home is about, as the server will send it. */
export interface Briefing {
    /** The most important first. */
    pending: PendingItem[];
    /** In order of time. */
    day: DayEntry[];
}
