import { Head, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import type { ProjectBoard } from '@/features/projects/board/board';
import { BoardScreen } from '@/features/projects/board/BoardScreen';
import { AppLayout } from '@/layouts/app/AppLayout';
import { defaultAccent } from '@/lib/accent';
import { prepareToasts } from '@/lib/notify';
import { manages } from '@/lib/role';
import type { SharedProps } from '@/types/page';

interface ProjectProps {
    board: ProjectBoard;
    maestro: MaestroAppearance;
    /** Whether the server can turn speech into text. */
    dictation: boolean;
}

/** A project, which is its board. */
export default function Project({ board, maestro, dictation }: ProjectProps) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    useEffect(() => void prepareToasts(), []);

    return (
        <>
            <Head title={board.name} />
            <BoardScreen
                key={board.id}
                board={board}
                maestro={maestro}
                accent={workspace?.accentColor || defaultAccent}
                manages={manages(workspace?.role)}
                dictation={dictation}
            />
        </>
    );
}

Project.layout = [AppLayout];
