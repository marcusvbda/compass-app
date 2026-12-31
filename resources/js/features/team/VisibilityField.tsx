import { useTranslation } from 'react-i18next';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { visibilities, type Visibility } from '@/features/team/schemas';

/** Who sees the tasks of the team. */
export function VisibilityField({ value, onChange }: { value: Visibility; onChange: (value: Visibility) => void }) {
    const { t } = useTranslation();

    return (
        <FieldGroup label={t('team.visibility.label')}>
            {(labelledBy) => (
                <SegmentedControl
                    {...labelledBy}
                    options={visibilities.map((option) => ({
                        value: option,
                        label: t(`team.visibility.${option}`),
                    }))}
                    value={value}
                    onChange={onChange}
                    stackOnPhone
                />
            )}
        </FieldGroup>
    );
}
