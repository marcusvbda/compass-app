import { router } from '@inertiajs/react';
import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';
import type { SentAnswer } from '@/features/conversation/turn';
import type { AnswerValue, Way } from '@/features/meeting/meeting';
import { type ApiError, send } from '@/lib/http';
import { noteStart } from '@/features/projects/justStarted';
import { visit } from '@/lib/visit';

/** What is sent as an answer: a value in the turn's shape, or the person's own words. */
export type AnswerBody = AnswerValue & { text?: string; spoken?: boolean };

/** Reads the meeting again, and keeps the control blocked until it arrives. */
function refresh() {
    return new Promise<void>((resolve) => {
        router.reload({ only: ['meeting'], onFinish: () => resolve() });
    });
}

/** The same text keeps its key, so that asking twice starts one meeting. */
function useCreationKey() {
    const last = useRef({ text: '', key: '' });

    return (text: string) => {
        if (last.current.text !== text || !last.current.key) {
            last.current = { text, key: crypto.randomUUID() };
        }

        return last.current.key;
    };
}

export function useStartMeeting() {
    const keyOf = useCreationKey();

    return useMutation<{ meeting: number }, ApiError, string>({
        mutationFn: (goal) => send('/meetings', { goal, creation_key: keyOf(goal) }),
        onSuccess: ({ meeting }) => visit(`/meetings/${meeting}`),
    });
}

/** What the person wrote on the home. `meeting` is null when it is not the goal of a project. */
export function useTellMaestro() {
    const keyOf = useCreationKey();

    return useMutation<{ meeting: number | null }, ApiError, string>({
        mutationFn: (message) => send('/maestro/messages', { message, creation_key: keyOf(message) }),
        onSuccess: ({ meeting }) => (meeting ? visit(`/meetings/${meeting}`) : undefined),
    });
}

const isOld = (kind: string) => kind === 'meeting-moved-on' || kind === 'plan-changed';

/** A change to the meeting, which the page then reads again. */
function useMeetingChange<Variables>(change: (variables: Variables) => Promise<void>) {
    return useMutation<void, ApiError, Variables>({
        mutationFn: change,
        onSuccess: refresh,
        // Another tab took it further: what is on the screen is old.
        onError: ({ failure }) => (isOld(failure.kind) ? refresh() : undefined),
    });
}

/** Everything that changes a meeting, all of it through the same address. */
export function useMeetingRequests(meetingId: number, planId = 0) {
    const address = `/meetings/${meetingId}`;
    const plan = `${address}/plans/${planId}`;

    return {
        answer: useMeetingChange(({ turn, body }: { turn: number; body: AnswerBody }) =>
            send(`${address}/turns/${turn}/answer`, body),
        ),
        retry: useMeetingChange(() => send(`${address}/attempts`)),
        /** Asks what would change with another answer. Turn 0 is the goal. */
        consider: useMeetingChange(({ turn, body }: { turn: number; body: AnswerBody }) =>
            send(`${address}/revisions`, { turn, ...body }),
        ),
        confirm: useMeetingChange((revision: number) => send(`${address}/revisions/${revision}`, undefined, 'PUT')),
        reconsider: useMeetingChange((revision: number) => send(`${address}/revisions/${revision}/attempts`)),
        leave: useMeetingChange(() => send(`${address}/revisions`, undefined, 'DELETE')),
        /** One at a time, because each correction makes the count again. */
        estimate: useMeetingChange(async (days: Record<string, number>) => {
            try {
                for (const [stage, amount] of Object.entries(days)) {
                    await send(`${address}/stages/${stage}`, { days: amount }, 'PUT');
                }
            } catch (error) {
                // The ones before it were taken.
                await refresh();
                throw error;
            }
        }),
        /** Asks for the plan, once the questions are over. */
        build: useMeetingChange(() => send(`${address}/plans`)),
        /** Asks for a change to the plan, in the person's own words. */
        adjust: useMeetingChange((request: SentAnswer) => send(`${address}/plans`, { plan: planId, ...request })),
        /** Takes one of the ways out of a plan that does not fit. */
        choose: useMeetingChange((way: Way['way']) => send(plan, { way }, 'PUT')),
        correct: useMeetingChange((days: Record<string, number>) => send(`${plan}/durations`, { days }, 'PUT')),
        accept: useMeetingChange(() => send(plan, undefined, 'PUT')),
        /** Leaves the plan as it was. */
        keep: useMeetingChange(() => send(`${address}/plans`, undefined, 'DELETE')),
        redraw: useMeetingChange(() => send(`${address}/plan-attempts`)),
    };
}

/** The end of a meeting: the plan becomes a project, or nothing. */
export function useDecision(meetingId: number) {
    const address = `/meetings/${meetingId}`;

    return {
        /** `seal` tells the server which dates and people the person saw. */
        approve: useMutation<{ project: number }, ApiError, { plan: number; seal: string }>({
            mutationFn: (seen) => send(`${address}/approval`, seen),
            onSuccess: ({ project }) => {
                noteStart(project);

                return visit(`/projects/${project}`);
            },
            onError: ({ failure }) => (isOld(failure.kind) ? refresh() : undefined),
        }),
        reject: useMutation<void, ApiError, void>({
            mutationFn: () => send(`${address}/rejection`),
            onSuccess: () => visit('/projects'),
            onError: ({ failure }) => (isOld(failure.kind) ? refresh() : undefined),
        }),
    };
}

export type MeetingRequests = ReturnType<typeof useMeetingRequests>;
