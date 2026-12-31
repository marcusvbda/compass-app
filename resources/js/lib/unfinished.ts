/**
 * Everything on the screen that does not work yet, and what each item has to do
 * before the product can be released. `npm run check:release` fails while
 * anything is listed here. Nothing else in the application may stand in for
 * something that does not exist.
 *
 * `scripts/check-release.mjs` reads this file with Node alone, so it imports
 * nothing.
 */
export const unfinished = {
    'projects-page': 'Open the projects of the workspace, which do not exist yet.',
    'routines-page': 'Open the routines of the workspace, which do not exist yet.',
    'home-example-data':
        'Send what needs the person, and their day, from the server. Until then features/home/exampleBriefing.ts stands in for it.',
    'home-view-plan': 'Open the plan the maestro prepared, for the owner to approve or change.',
    'home-postpone': 'Put the item off, so that the maestro brings it back later.',
    'home-start-task': 'Mark the task as started by the person, and open it.',
    'home-report-blocked':
        'Tell the maestro that the person is stuck. Open idea, not decided: ask for the reason and tell the maestro. The owner hears of it only if the maestro cannot solve it, or at once when the task is critical.',
    'home-send-message': 'Send what the person wrote to the maestro, and show the answer.',
    'home-voice-message': 'Let the person speak to the maestro in place of typing.',
} as const satisfies Record<string, string>;

export type Unfinished = keyof typeof unfinished;

/** Marks data written by hand that stands in for the server's. */
export function standIn<T>(_item: Unfinished, data: T): T {
    return data;
}
