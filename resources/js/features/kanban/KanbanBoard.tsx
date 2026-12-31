import { Plus } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Carousel } from '@/components/ui/Carousel';
import { RemoveBadge } from '@/components/ui/RemoveBadge';
import { revealInRow } from '@/components/ui/useCarousel';
import {
    type Board,
    isOptional,
    type OptionalPlace,
    type Place,
    places,
    type Problems,
} from '@/features/kanban/schemas';

/** The lines of the drawn cards of each column, as widths. */
const cards: Record<Place, number[][]> = {
    todo: [[86, 52], [64], [78, 40]],
    ready: [[72, 44]],
    doing: [[80, 58], [66]],
    review: [[84, 36]],
    done: [[70], [82, 48]],
};

interface KanbanBoardProps {
    board: Board;
    chosen: Place;
    problems: Problems;
    /** The color of the columns that follow the workspace. */
    accent: string;
    onChoose: (place: Place) => void;
    onAdd: (place: OptionalPlace) => void;
    onRemove: (place: OptionalPlace) => void;
}

/** The board as new ones will start, and the way to choose, add and remove its columns. */
export function KanbanBoard({ board, chosen, problems, accent, onChoose, onAdd, onRemove }: KanbanBoardProps) {
    const { t } = useTranslation();
    const count = places.filter((place) => board[place]).length;

    return (
        <Carousel previousLabel={t('settings.kanban.previous')} nextLabel={t('settings.kanban.next')}>
            <ol
                aria-label={t('settings.kanban.board')}
                className="kanban-board"
                style={{ '--columns': count } as CSSProperties}
            >
                {places.map((place) => {
                    const column = board[place];
                    const name = column?.name.trim() || t('settings.kanban.unnamed');

                    return (
                        <li
                            key={place}
                            data-empty={!column || undefined}
                            // A stage just added is as wide as it will be only once it has grown.
                            onTransitionEnd={(event) => {
                                if (event.target === event.currentTarget && chosen === place) {
                                    revealInRow(event.currentTarget);
                                }
                            }}
                        >
                            {column ? (
                                <button
                                    type="button"
                                    className="kanban-column"
                                    aria-pressed={chosen === place}
                                    data-invalid={problems[place] ? true : undefined}
                                    style={{ '--column': column.color ?? accent } as CSSProperties}
                                    onClick={(event) => {
                                        onChoose(place);
                                        revealInRow(event.currentTarget);
                                    }}
                                >
                                    <span className="kanban-title">
                                        <i aria-hidden />
                                        <b>{name}</b>
                                    </span>
                                    <span className="kanban-meaning">{t(`settings.kanban.meanings.${place}`)}</span>
                                    <span aria-hidden className="kanban-cards">
                                        {cards[place].map((lines, index) => (
                                            <span key={index} className="kanban-card">
                                                {lines.map((width) => (
                                                    <i key={width} style={{ width: `${width}%` }} />
                                                ))}
                                                <em />
                                            </span>
                                        ))}
                                    </span>
                                </button>
                            ) : (
                                isOptional(place) && (
                                    <button
                                        type="button"
                                        className="kanban-slot"
                                        aria-label={t(`settings.kanban.add.${place}`)}
                                        title={t(`settings.kanban.add.${place}`)}
                                        onClick={() => onAdd(place)}
                                    >
                                        <Plus aria-hidden />
                                    </button>
                                )
                            )}
                            {column && isOptional(place) && (
                                <RemoveBadge
                                    aria-label={t('settings.kanban.remove', { name })}
                                    title={t('settings.kanban.removeStage')}
                                    onClick={() => onRemove(place)}
                                />
                            )}
                        </li>
                    );
                })}
            </ol>
        </Carousel>
    );
}
