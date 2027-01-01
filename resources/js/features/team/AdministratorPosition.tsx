import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';

/** The position of who runs the workspace, which nobody edits. */
export function AdministratorPosition({ className }: { className?: string }) {
    const { t } = useTranslation();

    return (
        <FormField label={t('team.person.position')} hint={t('team.person.positionLocked')} className={className}>
            <Input locked value={t('team.administrator')} />
        </FormField>
    );
}
