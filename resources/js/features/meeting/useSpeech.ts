import { useState } from 'react';
import { usePrivateEvent, useReloadOnSubscribe } from '@/lib/realtime';

/**
 * What the maestro has said so far in the round, as it arrives. It is only for
 * the eyes: the turn that replaces it is the one the server checked.
 */
export function useSpeech(workspaceId: number | undefined, meetingId: number, round: number) {
    // The channel of meetings.Channel, and the event of meetings.Spoke.
    const channel = `workspaces.${workspaceId}.meetings.${meetingId}`;
    const [spoken, setSpoken] = useState({ round: 0, speech: '' });
    useReloadOnSubscribe(channel, 'meeting');
    usePrivateEvent<{ round: number; speech: string }>(channel, 'MeetingSpoke', setSpoken);

    return spoken.round === round ? spoken.speech : '';
}
