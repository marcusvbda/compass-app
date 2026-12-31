import { Link } from '@inertiajs/react';
import { CircleUserRound, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';
import { type PersonAccount, PersonButton } from '@/features/account/PersonButton';

interface PersonMenuProps {
    account: PersonAccount;
    signingOut: boolean;
    onSignOut: () => void;
    defaultOpen: boolean;
}

/** Who is signed in, the way to their account, and out. */
export function PersonMenu({ account, signingOut, onSignOut, defaultOpen }: PersonMenuProps) {
    const { t } = useTranslation();

    return (
        <Menu
            label={account.email}
            align="end"
            defaultOpen={defaultOpen}
            trigger={<PersonButton account={account} disabled={signingOut} />}
        >
            <MenuItem>
                <Link href="/settings/account">
                    <CircleUserRound aria-hidden />
                    {t('nav.account')}
                </Link>
            </MenuItem>
            <MenuSeparator />
            <MenuItem onSelect={onSignOut}>
                <button type="button">
                    <LogOut aria-hidden />
                    {t('auth.logout')}
                </button>
            </MenuItem>
        </Menu>
    );
}
