import { X } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { Person } from '@/features/team/schemas';

const tones = {
    brand: 'border-brand/40 bg-brand/5 text-brand',
    success: 'border-success/50 text-success',
    danger: 'border-danger/50 text-danger',
};

interface PersonCardProps {
    /** Someone invited has chosen no avatar yet. */
    person: Person & { avatarColor?: string | null; avatarUrl?: string | null };
    badge: { label: string; icon: ReactNode; tone?: keyof typeof tones };
    onEdit: () => void;
    /** Without it, the person cannot be removed. */
    onRemove?: () => void;
    removeLabel?: string;
    removing?: boolean;
    error?: string;
}

/** Someone in the team list. The card opens them to be edited. */
export function PersonCard({ person, badge, onEdit, onRemove, removeLabel, removing, error }: PersonCardProps) {
    const { t } = useTranslation();
    const detailsId = useId();

    return (
        <li>
            <div className="relative flex items-center gap-1 rounded-xl border border-line bg-field pr-1 transition-colors hover:border-control-border/70">
                <div id={detailsId} className="flex min-w-0 flex-1 items-center gap-3 p-2.5">
                    <Avatar
                        name={person.name}
                        seed={person.email}
                        color={person.avatarColor}
                        photo={person.avatarUrl}
                        className="size-10 text-sm"
                    />
                    <span className="grid min-w-0 flex-1">
                        <span className="truncate font-medium text-light">{person.name}</span>
                        <span className="truncate text-xs text-muted">{person.position}</span>
                        <span className="truncate text-xs text-subtle">{person.email}</span>
                    </span>
                    <span
                        className={cn(
                            'flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-xs max-[30rem]:sr-only [&_svg]:size-3.5',
                            tones[badge.tone ?? 'brand'],
                        )}
                    >
                        {badge.icon}
                        {badge.label}
                    </span>
                </div>
                {/* Over the whole card, so that its name is not at odds with the text under it. */}
                <button
                    type="button"
                    aria-label={t('team.edit', { name: person.name })}
                    aria-describedby={detailsId}
                    onClick={onEdit}
                    className="absolute inset-0 cursor-pointer rounded-xl"
                />
                {onRemove && (
                    <Button
                        variant="ghost"
                        size="icon"
                        // Above the card's own button.
                        className="relative z-10"
                        aria-label={removeLabel ?? t('team.remove', { name: person.name })}
                        loading={removing}
                        onClick={onRemove}
                    >
                        <X aria-hidden className="size-4" />
                    </Button>
                )}
            </div>
            {error && (
                <p role="alert" className="mt-1.5 text-[0.8125rem] leading-snug text-danger">
                    {error}
                </p>
            )}
        </li>
    );
}
