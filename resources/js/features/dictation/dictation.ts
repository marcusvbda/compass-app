/** Why nothing was written down. Each has words of its own on the screen. */
export type DictationFailure = 'denied' | 'no-microphone' | 'silent' | 'too-many' | 'over-budget' | 'failed';

/** Speaking in place of typing. What was said becomes text, and is never sent by itself. */
export interface Dictation {
    status: 'idle' | 'asking' | 'recording' | 'transcribing';
    /** Since the recording started. */
    seconds: number;
    /** How loud the last moments were, from 0 to 1, the latest at the end. */
    levels: readonly number[];
    failure: DictationFailure | null;
    /** `onText` receives what was said once it is text. */
    start: (onText: (text: string) => void) => void;
    /** Ends the recording and turns it into text. */
    stop: () => void;
}
