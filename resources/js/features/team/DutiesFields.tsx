import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/FormField';
import { Switch } from '@/components/ui/Switch';
import { Textarea } from '@/components/ui/Textarea';
import { AdministratorPosition } from '@/features/team/AdministratorPosition';
import { teamLimits } from '@/features/team/schemas';

interface ResponsibilitiesFieldProps {
    value: string;
    error?: string;
    maestroName: string;
    busy?: boolean;
    onChange: (value: string) => void;
}

/** What the person says of their own work. */
export function OwnResponsibilitiesField({ value, error, maestroName, busy, onChange }: ResponsibilitiesFieldProps) {
    const { t } = useTranslation();

    return (
        <FormField
            label={
                <>
                    {t('team.duties.responsibilities')} <span className="text-subtle">{t('onboarding.optional')}</span>
                </>
            }
            hint={t('team.person.responsibilitiesHint', { name: maestroName })}
            error={error}
        >
            <Textarea
                name="responsibilities"
                rows={4}
                maxLength={teamLimits.responsibilities}
                readOnly={busy}
                placeholder={t('team.duties.placeholder')}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
        </FormField>
    );
}

export interface AdministratorDuties {
    responsibilities: string;
    participates_in_operation: boolean;
}

interface AdministratorDutiesFieldsProps {
    values: AdministratorDuties;
    errors: Partial<Record<string, string>>;
    maestroName: string;
    busy?: boolean;
    onChange: <Field extends keyof AdministratorDuties>(field: Field, value: AdministratorDuties[Field]) => void;
}

/** What someone who runs the workspace does in its operation, and whether they take part in it. */
export function AdministratorDutiesFields({
    values,
    errors,
    maestroName,
    busy,
    onChange,
}: AdministratorDutiesFieldsProps) {
    const { t } = useTranslation();
    const participates = values.participates_in_operation;

    return (
        <>
            <AdministratorPosition className="mt-0" />
            <OwnResponsibilitiesField
                value={values.responsibilities}
                error={errors.responsibilities}
                maestroName={maestroName}
                busy={busy}
                onChange={(value) => onChange('responsibilities', value)}
            />
            <div className="mt-5 rounded-xl border border-line bg-field px-4 py-3">
                <Switch
                    label={t('team.duties.participates')}
                    hint={t(participates ? 'team.duties.on' : 'team.duties.off')}
                    checked={participates}
                    disabled={busy}
                    onCheckedChange={(checked) => onChange('participates_in_operation', checked)}
                />
                <div className="mt-3 grid gap-2 border-t border-line pt-3 text-[0.8125rem] leading-relaxed text-muted">
                    <p>{t('team.duties.explanation.switch', { name: maestroName })}</p>
                    <p>{t('team.duties.explanation.authority', { name: maestroName })}</p>
                </div>
            </div>
        </>
    );
}
