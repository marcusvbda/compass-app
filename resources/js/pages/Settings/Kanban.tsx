import { Head, usePage } from '@inertiajs/react';
import { RotateCcw } from 'lucide-react';
import { type SyntheticEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { revealInRow } from '@/components/ui/useCarousel';
import { ColumnEditor } from '@/features/kanban/ColumnEditor';
import { KanbanBoard } from '@/features/kanban/KanbanBoard';
import {
    type Board,
    type ColumnValue,
    isOptional,
    type OptionalPlace,
    type Place,
    type SavedColumn,
    toBoard,
} from '@/features/kanban/schemas';
import { useKanbanForm } from '@/features/kanban/useKanbanForm';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import { type SavedMaestro, savedValues } from '@/features/onboarding/savedMaestro';
import { SettingsFrame } from '@/features/settings/SettingsFrame';
import { defaultAccent, useAccent } from '@/lib/accent';
import type { SharedProps } from '@/types/page';
import { settingsFrame } from '@/layouts/settings/settingsFrame';

interface KanbanProps {
    columns: SavedColumn[];
    /** Every place as the product suggests it, the optional ones included. */
    originals: SavedColumn[];
    maestro: SavedMaestro;
}

export default function Kanban({ columns, originals, maestro }: KanbanProps) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const formId = useId();
    const accent = (workspace?.accentColor || defaultAccent).toLowerCase();
    useAccent(accent);
    const form = useKanbanForm(toBoard(columns));
    const [chosen, setChosen] = useState<Place>('todo');
    /** The stages removed on this visit, which come back as they were. */
    const [removed, setRemoved] = useState<Partial<Record<OptionalPlace, ColumnValue>>>({});
    const [character] = useState(() => savedValues(maestro));
    const editor = useRef<HTMLFormElement>(null);

    const original = toBoard(originals);
    const start: Board = { ...original, ready: null, review: null };
    const column = form.board[chosen] ?? form.board.todo;

    // Once the column is chosen, its field is on screen.
    const focus = (name: 'name' | 'description', select = false) =>
        requestAnimationFrame(() => {
            const field = editor.current?.querySelector<HTMLInputElement>(`[name="${name}"]`);
            field?.focus();
            if (select) {
                field?.select();
            }
            revealInRow(document.querySelector('.kanban-column[aria-pressed="true"]')?.parentElement);
        });

    const add = (place: OptionalPlace) => {
        form.change({ ...form.board, [place]: removed[place] ?? original[place] });
        setChosen(place);
        focus('name', true);
    };

    const remove = (place: OptionalPlace) => {
        setRemoved({ ...removed, [place]: form.board[place] ?? undefined });
        form.change({ ...form.board, [place]: null });
        if (chosen === place) {
            setChosen(place === 'ready' ? 'todo' : 'doing');
        }
    };

    const submit = (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        const wrong = form.submit();
        if (wrong) {
            setChosen(wrong);
            focus(form.problems[wrong]?.name ? 'name' : 'description');
        }
    };

    /** What the maestro makes of the chosen column. */
    const comment = () => {
        const name = column.name.trim() || t('settings.kanban.say.thisColumn');
        if (!isOptional(chosen)) {
            return t(`settings.kanban.say.${chosen}`, { name });
        }

        return t(column.description.trim() ? 'settings.kanban.say.described' : 'settings.kanban.say.undescribed', {
            name,
        });
    };

    return (
        <SettingsFrame
            save={{
                form: formId,
                dirty: form.dirty,
                saving: form.save.isPending,
                saved: form.save.isSuccess,
                error: form.save.error,
            }}
        >
            <Head title={t('settings.title')} />
            <main className="onboarding-panel kanban">
                <header className="kanban-head">
                    <div>
                        <h1 className="text-[1.75rem] leading-tight font-medium">{t('settings.kanban.title')}</h1>
                        <p className="mt-2 max-w-[60ch] font-[350] text-muted">{t('settings.kanban.description')}</p>
                    </div>
                    {JSON.stringify(form.board) !== JSON.stringify(start) && (
                        <Button
                            variant="ghost"
                            onClick={() => {
                                form.change(start);
                                setChosen('todo');
                            }}
                        >
                            <RotateCcw aria-hidden className="size-4" />
                            {t('settings.kanban.reset')}
                        </Button>
                    )}
                </header>

                <KanbanBoard
                    board={form.board}
                    chosen={chosen}
                    problems={form.problems}
                    accent={accent}
                    onChoose={setChosen}
                    onAdd={add}
                    onRemove={remove}
                />

                <div className="kanban-detail">
                    <form
                        id={formId}
                        ref={editor}
                        noValidate
                        onSubmit={submit}
                        aria-label={column.name.trim() || t('settings.kanban.unnamed')}
                        className="onboarding-form kanban-editor"
                    >
                        <ColumnEditor
                            place={chosen}
                            column={column}
                            problems={form.problems[chosen]}
                            accent={accent}
                            gray={original.todo.color ?? accent}
                            onChange={(next) => form.change({ ...form.board, [chosen]: next })}
                            onRemove={() => isOptional(chosen) && remove(chosen)}
                        />
                    </form>
                    <div className="kanban-stage">
                        <OnboardingStage
                            step="workspace"
                            accent={accent}
                            maestro={character}
                            onEyes={() => undefined}
                            name={maestro.name}
                            line={comment()}
                        />
                    </div>
                </div>
            </main>
        </SettingsFrame>
    );
}

Kanban.layout = settingsFrame;
