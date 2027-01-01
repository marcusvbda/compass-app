import { type SyntheticEvent, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Textarea } from '@/components/ui/Textarea';
import { givenRoles, type Person, personSchema, teamLimits } from '@/features/team/schemas';
import { AdministratorPosition } from '@/features/team/AdministratorPosition';
import type { ApiError } from '@/lib/http';
import { useValidatedForm } from '@/lib/useValidatedForm';

interface PersonDialogProps {
    /** The person being added or edited. A new one has only the address. */
    person: Person;
    editing: boolean;
    /** Set for someone with an account, whose name is theirs to change. */
    nameLocked?: boolean;
    /** Whether the one who edits may make administrators, as only the owner does. */
    givesRoles: boolean;
    maestroName: string;
    /** A save that is in flight, and why the last one failed. */
    saving?: boolean;
    error?: ApiError | null;
    /** `fail` shows errors the server found, on their fields. */
    onSave: (person: Person, fail: (errors: Record<string, string>) => void) => void;
    onClose: () => void;
}

/** Asks who the person is in the team. Mount it once per person. */
export function PersonDialog({
    person,
    editing,
    nameLocked = false,
    givesRoles,
    maestroName,
    saving = false,
    error = null,
    onSave,
    onClose,
}: PersonDialogProps) {
    const { t } = useTranslation();
    const formId = useId();
    const form = useValidatedForm(personSchema, {
        name: person.name,
        role: person.role,
        // An administrator's is not theirs, so there is nothing to start from.
        position: person.role === 'admin' ? '' : person.position,
        responsibilities: person.responsibilities,
    });
    const administrator = form.values.role === 'admin';
    // A refused address belongs to no field of this dialog.
    const refused = error?.failure.kind === 'validation' ? error.failure.fields.email : undefined;

    const save = (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!saving && form.validate(event.currentTarget)) {
            const answers = personSchema.parse(form.values);
            onSave({ ...answers, position: administrator ? '' : answers.position, email: person.email }, form.fail);
        }
    };

    return (
        <Dialog
            open
            onClose={onClose}
            title={t(editing ? 'team.person.editTitle' : 'team.person.title')}
            description={person.email}
            closeLabel={t('team.person.close')}
            footer={
                <>
                    <Button variant="secondary" disabled={saving} onClick={onClose}>
                        {t('team.person.cancel')}
                    </Button>
                    <Button type="submit" form={formId} loading={saving}>
                        {t(editing ? 'team.person.save' : 'team.person.add')}
                    </Button>
                </>
            }
        >
            <form id={formId} noValidate onSubmit={save}>
                <RequestError error={error} />
                {refused && (
                    <p role="alert" className="mb-4 text-[0.8125rem] leading-snug text-danger">
                        {refused}
                    </p>
                )}
                <FormField
                    label={t('team.person.name')}
                    hint={nameLocked ? t('team.person.nameLocked') : undefined}
                    error={form.errors.name}
                    className="mt-0"
                >
                    <Input
                        name="name"
                        autoComplete="off"
                        locked={nameLocked}
                        maxLength={teamLimits.inviteeName}
                        value={form.values.name}
                        onChange={(event) => form.set('name', event.target.value)}
                    />
                </FormField>
                {givesRoles && (
                    <FieldGroup
                        label={t('team.person.role')}
                        hint={t(`team.person.roleHint.${form.values.role}`)}
                        error={form.errors.role}
                    >
                        {(labelledBy) => (
                            <SegmentedControl
                                {...labelledBy}
                                options={givenRoles.map((role) => ({ value: role, label: t(`team.roles.${role}`) }))}
                                value={form.values.role}
                                onChange={(role) => form.set('role', role)}
                            />
                        )}
                    </FieldGroup>
                )}
                {administrator ? (
                    <AdministratorPosition />
                ) : (
                    <FormField label={t('team.person.position')} error={form.errors.position}>
                        <Input
                            name="position"
                            autoComplete="off"
                            maxLength={teamLimits.position}
                            placeholder={t('team.person.positionPlaceholder')}
                            value={form.values.position}
                            onChange={(event) => form.set('position', event.target.value)}
                        />
                    </FormField>
                )}
                <FormField
                    label={
                        <>
                            {t('team.person.responsibilities')}{' '}
                            <span className="text-subtle">{t('onboarding.optional')}</span>
                        </>
                    }
                    hint={t('team.person.responsibilitiesHint', { name: maestroName })}
                    error={form.errors.responsibilities}
                >
                    <Textarea
                        name="responsibilities"
                        maxLength={teamLimits.responsibilities}
                        placeholder={t('team.person.responsibilitiesPlaceholder')}
                        value={form.values.responsibilities}
                        onChange={(event) => form.set('responsibilities', event.target.value)}
                    />
                </FormField>
            </form>
        </Dialog>
    );
}
