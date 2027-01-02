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
    'routines-page': 'Open the routines of the workspace, which do not exist yet.',
    'home-example-data':
        'Send what needs the person, and their day, from the server. Until then features/home/exampleBriefing.ts stands in for it.',
    'home-view-plan': 'Open the plan the maestro prepared, for the owner to approve or change.',
    'home-postpone': 'Put the item off, so that the maestro brings it back later.',
    'home-start-task': 'Mark the task as started by the person, and open it.',
    'home-report-blocked':
        'Tell the maestro that the person is stuck. Open idea, not decided: ask for the reason and tell the maestro. The owner hears of it only if the maestro cannot solve it, or at once when the task is critical.',
    'home-send-message': 'Answer what the person wrote when it is not the goal of a project.',
    'project-start-manual': 'Let the owner set a project up by hand, without the maestro: its goal, people, and tasks.',
    'meeting-build-routine': 'Set up what has no day to end as a routine: what repeats, how often, and who does it.',
    'project-ask-maestro': 'Answer what the person asks or tells about a project, from its board.',
    'project-delay-alerts': 'Tell who runs the project, and who does the task, that something is late or about to be.',
    'task-move': 'Start a task and move it from one column of the board to another, by dragging it too.',
    'task-deliver':
        'Deliver a task with its evidence: a photo, a link with its preview, or a yes or no. Ask the person for it when the day comes.',
    'task-review': 'Accept what was delivered, or send it back saying what is missing.',
    'team-absences':
        'Keep when each person is away, such as on holiday, so that every plan counts it. Today an absence belongs to one plan alone.',
    'account-phone-notices': 'Send notices to the phone of who allows it, and let them choose which.',
} as const satisfies Record<string, string>;

export type Unfinished = keyof typeof unfinished;

/** Marks data written by hand that stands in for the server's. */
export function standIn<T>(_item: Unfinished, data: T): T {
    return data;
}
