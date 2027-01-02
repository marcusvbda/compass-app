import { usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import type { Meeting as MeetingView } from '@/features/meeting/meeting';
import { MeetingScreen } from '@/features/meeting/MeetingScreen';
import { useWorkspaceAccess } from '@/features/workspace/useWorkspaceAccess';
import { defaultAccent, useAccent } from '@/lib/accent';
import { prepareToasts } from '@/lib/notify';
import type { SharedProps } from '@/types/page';

interface MeetingProps {
    maestro: MaestroAppearance;
    /** Whether the server can turn speech into text. */
    dictation: boolean;
    meeting: MeetingView;
}

/** The planning meeting. It frames itself, because nothing else is done meanwhile. */
export default function Meeting({ maestro, dictation, meeting }: MeetingProps) {
    const { appName, workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    useAccent(workspace?.accentColor, 'frame');
    useWorkspaceAccess();
    useEffect(() => void prepareToasts(), []);

    return (
        <MeetingScreen
            key={meeting.id}
            meeting={meeting}
            maestro={maestro}
            accent={workspace?.accentColor || defaultAccent}
            appName={appName}
            workspaceId={workspace?.id}
            dictation={dictation}
        />
    );
}
