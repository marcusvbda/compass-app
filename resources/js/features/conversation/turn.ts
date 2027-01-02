import type { ReactNode } from 'react';

/** One thing the maestro says, and what it asks. */
export interface ConversationTurn {
    /** Tells one turn from another: what was typed for one does not pass to the next. */
    id: string | number;
    speech: string;
    question: string;
    /** The question again, for who answers in their own words. */
    openQuestion?: string;
}

/** What the person answered, as they see it. */
export interface SentAnswer {
    text: string;
    /** Said aloud, and not typed. */
    spoken: boolean;
}

/** Where the conversation is. */
export type ConversationState =
    | { status: 'asking' }
    /** `speech` is what has arrived so far. */
    | { status: 'thinking'; speech?: string; sent?: SentAnswer }
    | { status: 'failed'; message: ReactNode; sent?: SentAnswer; onRetry?: () => void; retrying?: boolean };
