import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { useLitLine } from '@/components/ui/useLitLine';
import type { HomeRole, PendingItem } from '@/features/home/briefing';
import { useUnfinished } from '@/lib/useUnfinished';

const actions = {
    owner: [
        { item: 'home-view-plan', label: 'home.pending.viewPlan' },
        { item: 'home-postpone', label: 'home.pending.postpone' },
    ],
    operator: [
        { item: 'home-start-task', label: 'home.pending.start' },
        { item: 'home-report-blocked', label: 'home.pending.blocked' },
    ],
} as const;

/** What waits for the person. One item is open at a time, and the lit line is on it. */
export function PendingList({ items, role }: { items: PendingItem[]; role: HomeRole }) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();
    const list = useRef<HTMLUListElement>(null);
    const [open, setOpen] = useState<string | null>(items[0]?.id ?? null);
    const id = useId();
    useLitLine(list, 'y', open ?? undefined, '[data-open]');

    return (
        <ul ref={list} aria-label={t('home.pending.label')} className="home-pending">
            {items.map((item) => {
                const shown = item.id === open;
                const panel = `${id}-${item.id}`;

                return (
                    <li key={item.id} data-open={shown || undefined}>
                        <h2>
                            <button
                                type="button"
                                aria-expanded={shown}
                                aria-controls={panel}
                                aria-describedby={`${panel}-detail`}
                                onClick={() => setOpen(shown ? null : item.id)}
                            >
                                {item.title}
                            </button>
                        </h2>
                        <p id={`${panel}-detail`}>{item.detail}</p>
                        <div id={panel} hidden={!shown} className="home-pending-actions">
                            {actions[role].map((action, index) => (
                                <Button
                                    key={action.item}
                                    variant={index === 0 ? 'primary' : 'ghost'}
                                    onClick={() => unfinished(action.item)}
                                >
                                    {t(action.label)}
                                </Button>
                            ))}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
