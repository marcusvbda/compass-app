import { Link } from '@inertiajs/react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { PersonBadges } from '@/features/team/PersonBadges';
import type { WorkspaceRole } from '@/lib/role';

interface PersonCardProps {
    person: {
        name: string;
        email: string;
        role: WorkspaceRole;
        position: string;
        responsibilities: string;
        /** False for who only runs the workspace. */
        participatesInOperation?: boolean;
        /** Someone invited has chosen no avatar yet. */
        avatarColor?: string | null;
        avatarUrl?: string | null;
    };
    /** After the name, such as that it is the person looking. */
    note?: string;
    /** Where an invitation stands. Someone who joined has none. */
    status?: { label: string; icon: ReactNode; tone?: BadgeTone };
    /** Opens the person to be edited. Without it or `href`, the card only shows them. */
    onEdit?: () => void;
    /** The page where the person is edited, instead. */
    href?: string;
    /** A `RemoveBadge`, or what asks before it. Without it, the person cannot be removed. */
    remove?: ReactNode;
    /** The button of a menu about the person. */
    options?: ReactNode;
    error?: string;
}

/** Someone in the team list. */
export function PersonCard({ person, note, status, onEdit, href, remove, options, error }: PersonCardProps) {
    const { t } = useTranslation();
    const detailsId = useId();
    // Over the whole card, so that its name is not at odds with the text under it.
    const cover = {
        'aria-label': t('team.edit', { name: person.name }),
        'aria-describedby': detailsId,
        className: 'absolute inset-0 cursor-pointer rounded-xl',
    };

    return (
        <li>
            <div
                className={
                    onEdit || href
                        ? 'relative rounded-xl border border-line bg-field transition-colors hover:border-control-border/70'
                        : 'relative rounded-xl border border-line bg-field'
                }
            >
                <div id={detailsId} className="flex min-w-0 items-start gap-3 p-3">
                    <Avatar
                        name={person.name}
                        seed={person.email}
                        color={person.avatarColor}
                        photo={person.avatarUrl}
                        className="size-10 text-sm"
                    />
                    <span className="grid min-w-0 flex-1 gap-2">
                        <span className="grid min-w-0">
                            <span className="flex min-w-0 items-baseline gap-1.5">
                                <span className="truncate font-medium text-light">{person.name}</span>
                                {note && <span className="shrink-0 text-xs text-subtle">{note}</span>}
                            </span>
                            <span className="truncate text-xs text-subtle">{person.email}</span>
                        </span>
                        <PersonBadges role={person.role} position={person.position} />
                        {person.participatesInOperation === false && (
                            <span className="text-[0.8125rem] text-muted">{t('team.onlyAdministers')}</span>
                        )}
                        {person.participatesInOperation !== false && person.responsibilities && (
                            <span className="line-clamp-2 text-[0.8125rem] leading-snug wrap-anywhere text-muted">
                                {person.responsibilities}
                            </span>
                        )}
                    </span>
                    {status && (
                        <Badge icon={status.icon} tone={status.tone} className="shrink-0 max-[30rem]:sr-only">
                            {status.label}
                        </Badge>
                    )}
                </div>
                {/* Over what covers the card. */}
                {options && <div className="absolute right-1.5 bottom-1.5 z-10">{options}</div>}
                {href && <Link href={href} {...cover} />}
                {onEdit && <button type="button" onClick={onEdit} {...cover} />}
                {remove}
            </div>
            {error && (
                <p role="alert" className="mt-1.5 text-[0.8125rem] leading-snug text-danger">
                    {error}
                </p>
            )}
        </li>
    );
}
