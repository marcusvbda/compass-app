import { Plus } from 'lucide-react';
import { type SyntheticEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { inviteEmailSchema, teamLimits } from '@/features/team/schemas';

/** The address typed and not yet added: a `useValidatedForm` of `inviteEmailSchema`. */
export interface EmailForm {
    values: { email: string };
    errors: Partial<Record<string, string>>;
    set: (field: 'email', value: string) => void;
    reset: () => void;
    fail: (errors: Record<string, string>) => void;
    validate: (form: HTMLFormElement) => boolean;
}

interface InviteFormProps {
    email: EmailForm;
    ownEmail: string;
    /** The addresses already in the list. */
    taken: readonly string[];
    full: boolean;
    /** A valid address that is not in the list yet. */
    onAddress: (address: string) => void;
}

export function InviteForm({ email, ownEmail, taken, full, onAddress }: InviteFormProps) {
    const { t } = useTranslation();
    const form = useRef<HTMLFormElement>(null);

    const add = (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!email.validate(event.currentTarget)) {
            return;
        }
        const address = inviteEmailSchema.parse(email.values).email;

        if (address === ownEmail.toLowerCase()) {
            email.fail({ email: t('validation.email.own') });
        } else if (taken.includes(address)) {
            email.fail({ email: t('validation.email.repeated') });
        } else {
            onAddress(address);
        }
    };

    return (
        <form ref={form} noValidate onSubmit={add} className="flex items-start gap-2">
            <FormField
                label={t('team.email')}
                hint={full ? t('team.full', { count: teamLimits.invitations }) : undefined}
                error={email.errors.email}
                className="min-w-0 flex-1"
            >
                <Input
                    name="email"
                    type="email"
                    autoComplete="off"
                    maxLength={teamLimits.email}
                    disabled={full}
                    placeholder={t('team.emailPlaceholder')}
                    value={email.values.email}
                    onChange={(event) => email.set('email', event.target.value)}
                />
            </FormField>
            {/* Level with the input, whatever its label and messages take. */}
            {/* On a phone the sign alone, so that the address has room. */}
            <Button
                type="submit"
                variant="secondary"
                disabled={full}
                className="mt-[1.65rem] max-sm:size-12 max-sm:px-0"
            >
                <Plus aria-hidden className="size-4" />
                <span className="max-sm:sr-only">{t('team.add')}</span>
            </Button>
        </form>
    );
}
