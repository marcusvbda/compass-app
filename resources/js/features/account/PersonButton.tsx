import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import type { AnchorProps } from '@/components/ui/GlassAnchor';

export interface PersonAccount {
    name: string;
    email: string;
    avatarColor: string | null;
    avatarUrl: string | null;
}

type PersonButtonProps = Omit<ComponentProps<'button'>, 'className'> & AnchorProps & { account: PersonAccount };

/** The person's avatar, which opens their menu. */
export function PersonButton({ account, underlay, ...props }: PersonButtonProps) {
    const { t } = useTranslation();

    return (
        // Named by text of its own: a label would have to contain the initials that are drawn.
        <button type="button" {...props} className="navbar-person">
            {underlay}
            <span className="sr-only">{t('nav.person', { name: account.name })}</span>
            <Avatar
                name={account.name}
                seed={account.email}
                color={account.avatarColor}
                photo={account.avatarUrl}
                className="size-9 text-sm"
            />
        </button>
    );
}
