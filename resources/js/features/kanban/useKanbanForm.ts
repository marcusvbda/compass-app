import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    type Board,
    boardSchema,
    places,
    type Problems,
    problemsOf,
    refusedProblems,
    type SavedColumn,
    toColumns,
} from '@/features/kanban/schemas';
import { reload } from '@/features/settings/useSettingsForm';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';

/** The board being edited, and the one mutation that saves it whole. */
export function useKanbanForm(initial: Board) {
    const { t } = useTranslation();
    const [board, setBoard] = useState(initial);
    const [saved, setSaved] = useState(initial);
    const [refused, setRefused] = useState<Problems>({});
    const save = useMutation<void, ApiError, { sent: SavedColumn[]; board: Board }>({
        mutationFn: ({ sent }) => send('/settings/kanban', { columns: sent }, 'PUT'),
        onSuccess: async (_, variables) => {
            setSaved(variables.board);
            // The sidebar counts the columns.
            await reload();
            void notify.success(t('settings.saved'));
        },
        onError: ({ failure }, { sent }) => {
            if (failure.kind === 'validation') {
                setRefused(refusedProblems(failure.fields, sent));
            }
        },
    });

    const change = (next: Board) => {
        save.reset();
        setRefused({});
        setBoard(next);
    };

    const own = problemsOf(board, (key) => t(key) as string);
    const problems: Problems = { ...refused, ...own };

    /** Saves, or says which column is in the way. */
    const submit = () => {
        const wrong = places.find((place) => own[place]);
        if (wrong) {
            return wrong;
        }
        if (!save.isPending) {
            save.mutate({ sent: toColumns(boardSchema.parse(board) as Board), board });
        }

        return undefined;
    };

    return { board, change, submit, save, problems, dirty: JSON.stringify(board) !== JSON.stringify(saved) };
}
