import { useMutation } from '@tanstack/react-query';
import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import * as z from 'zod/mini';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { reload } from '@/features/settings/useSettingsForm';
import { AdministratorDutiesFields, OwnResponsibilitiesField } from '@/features/team/DutiesFields';
import { position, responsibilities, teamLimits } from '@/features/team/schemas';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';
import { useValidatedForm } from '@/lib/useValidatedForm';

/** What the signed-in person does in the workspace in use. */
export interface OperationData {
    position: string;
    responsibilities: string;
    participates: boolean;
}

const administratorSchema = z.object({ responsibilities, participates_in_operation: z.boolean() });
const operatorSchema = z.object({ position, responsibilities });

function useSaveOperation() {
    const { t } = useTranslation();

    return useMutation<void, ApiError, object>({
        mutationFn: (values) => send('/settings/operation', values, 'PUT'),
        onSuccess: async () => {
            await reload();
            void notify.success(t('settings.account.operationSaved'));
        },
    });
}

interface OperationFormProps {
    operation: OperationData;
    maestroName: string;
    /** Whether the person runs the workspace, and so chooses to be in its operation. */
    administrator: boolean;
}

export function OperationForm({ operation, maestroName, administrator }: OperationFormProps) {
    return administrator ? (
        <AdministratorForm operation={operation} maestroName={maestroName} />
    ) : (
        <OperatorForm operation={operation} maestroName={maestroName} />
    );
}

type FormProps = Omit<OperationFormProps, 'administrator'>;

function AdministratorForm({ operation, maestroName }: FormProps) {
    const save = useSaveOperation();
    const form = useValidatedForm(administratorSchema, {
        responsibilities: operation.responsibilities,
        participates_in_operation: operation.participates,
    });

    return (
        <Frame save={save} onSubmit={form.submit(save)}>
            <AdministratorDutiesFields
                values={form.values}
                errors={form.errors}
                maestroName={maestroName}
                busy={save.isPending}
                onChange={form.set}
            />
        </Frame>
    );
}

function OperatorForm({ operation, maestroName }: FormProps) {
    const { t } = useTranslation();
    const save = useSaveOperation();
    const form = useValidatedForm(operatorSchema, {
        position: operation.position,
        responsibilities: operation.responsibilities,
    });

    return (
        <Frame save={save} onSubmit={form.submit(save)}>
            <FormField label={t('team.person.position')} error={form.errors.position} className="mt-0">
                <Input
                    name="position"
                    autoComplete="off"
                    maxLength={teamLimits.position}
                    readOnly={save.isPending}
                    placeholder={t('team.person.positionPlaceholder')}
                    value={form.values.position}
                    onChange={(event) => form.set('position', event.target.value)}
                />
            </FormField>
            <OwnResponsibilitiesField
                value={form.values.responsibilities}
                error={form.errors.responsibilities}
                maestroName={maestroName}
                busy={save.isPending}
                onChange={(value) => form.set('responsibilities', value)}
            />
        </Frame>
    );
}

interface FrameProps {
    save: ReturnType<typeof useSaveOperation>;
    onSubmit: ComponentProps<'form'>['onSubmit'];
    children: ReactNode;
}

function Frame({ save, onSubmit, children }: FrameProps) {
    const { t } = useTranslation();

    return (
        <form
            noValidate
            aria-labelledby="account-operation"
            className="mt-8 border-t border-line pt-6"
            onSubmit={onSubmit}
        >
            <h2 id="account-operation" className="mb-4 text-base font-medium">
                {t('settings.account.operation')}
            </h2>
            {children}
            <RequestError error={save.error} />
            <div className="mt-5 flex justify-end">
                <Button type="submit" variant="secondary" loading={save.isPending} className="max-md:w-full">
                    {t('settings.account.saveOperation')}
                </Button>
            </div>
        </form>
    );
}
