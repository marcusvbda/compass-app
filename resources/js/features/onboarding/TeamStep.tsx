import { Mail } from 'lucide-react';
import { type SyntheticEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/Alert';
import { RemoveBadge } from '@/components/ui/RemoveBadge';
import type { TeamValues } from '@/features/onboarding/schemas';
import { type EmailForm, InviteForm } from '@/features/team/InviteForm';
import { PersonCard } from '@/features/team/PersonCard';
import { PersonDialog } from '@/features/team/PersonDialog';
import { type Person, teamLimits } from '@/features/team/schemas';
import { VisibilityField } from '@/features/team/VisibilityField';

interface TeamStepProps {
    /** The form the bottom bar submits. */
    id: string;
    values: TeamValues;
    onChange: (values: TeamValues) => void;
    email: EmailForm;
    /** By `invitations.<index>.<field>`, and `team` for the whole step. */
    errors: Partial<Record<string, string>>;
    ownerEmail: string;
    maestroName: string;
    onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function TeamStep({ id, values, onChange, email, errors, ownerEmail, maestroName, onSubmit }: TeamStepProps) {
    const { t } = useTranslation();
    const [asking, setAsking] = useState<{ person: Person; editing: boolean } | null>(null);
    const invite = useRef<HTMLDivElement>(null);

    const save = (person: Person) => {
        const invitations = asking?.editing
            ? values.invitations.map((current) => (current.email === person.email ? person : current))
            : [...values.invitations, person];
        onChange({ ...values, invitations });
        if (!asking?.editing) {
            email.reset();
        }
        setAsking(null);
    };

    const remove = (address: string) => {
        onChange({ ...values, invitations: values.invitations.filter((person) => person.email !== address) });
        // Its button is gone, so the focus would fall to the page.
        invite.current?.querySelector('input')?.focus();
    };

    return (
        <div>
            <div ref={invite}>
                <InviteForm
                    email={email}
                    ownEmail={ownerEmail}
                    taken={values.invitations.map((person) => person.email)}
                    full={values.invitations.length >= teamLimits.invitations}
                    onAddress={(address) =>
                        setAsking({
                            editing: false,
                            person: { email: address, name: '', role: 'operator', position: '', responsibilities: '' },
                        })
                    }
                />
            </div>

            {values.invitations.length > 0 && (
                <>
                    <ul
                        aria-label={t('team.list')}
                        // Scrolls inside itself, so a large team does not stretch the page.
                        // The room above and at the side is for the half of each mark that is out,
                        // and its ring of focus.
                        className="mt-2 -mr-4.5 grid max-h-64 gap-3.5 overflow-y-auto pt-3 pr-4.5"
                    >
                        {values.invitations.map((person, index) => (
                            <PersonCard
                                key={person.email}
                                person={person}
                                status={{ label: t('onboarding.team.badge'), icon: <Mail aria-hidden /> }}
                                onEdit={() => setAsking({ person, editing: true })}
                                remove={
                                    <RemoveBadge
                                        aria-label={t('team.remove', { name: person.name })}
                                        onClick={() => remove(person.email)}
                                    />
                                }
                                error={
                                    Object.entries(errors).find(([key]) => key.startsWith(`invitations.${index}.`))?.[1]
                                }
                            />
                        ))}
                    </ul>
                    <VisibilityField
                        value={values.visibility}
                        onChange={(visibility) => onChange({ ...values, visibility })}
                    />
                </>
            )}

            {errors.team && (
                <Alert variant="error" className="mt-5">
                    {errors.team}
                </Alert>
            )}
            <p className="mt-4 text-xs text-muted">{t('onboarding.team.hint')}</p>

            {/* Empty: "Continue" in the bottom bar submits it, and Enter in the field above adds a person. */}
            <form id={id} noValidate onSubmit={onSubmit} />

            {asking && (
                <PersonDialog
                    person={asking.person}
                    editing={asking.editing}
                    givesRoles
                    maestroName={maestroName}
                    onSave={save}
                    onClose={() => setAsking(null)}
                />
            )}
        </div>
    );
}
