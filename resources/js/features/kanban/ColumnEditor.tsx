import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { FieldGroup } from '@/components/ui/FieldGroup';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { columnLimits, type ColumnValue, isOptional, type Place, type Problems } from '@/features/kanban/schemas';
import { readyColors } from '@/lib/readyColors';

interface ColumnEditorProps {
    place: Place;
    column: ColumnValue;
    problems: Problems[Place];
    accent: string;
    /** The grey of a column that has not started. */
    gray: string;
    onChange: (column: ColumnValue) => void;
    onRemove: () => void;
}

/** The name and color of the chosen column, and what happens there if it is an optional stage. */
export function ColumnEditor({ place, column, problems, accent, gray, onChange, onRemove }: ColumnEditorProps) {
    const { t } = useTranslation();
    // The workspace's color first: choosing it is following it.
    const colors = [
        { value: accent, label: t('settings.kanban.workspaceColor') },
        ...[
            { value: gray, label: t('onboarding.colors.gray') },
            ...readyColors.map(({ id, value }) => ({ value, label: t(`onboarding.colors.${id}`) })),
        ].filter(({ value }) => value !== accent),
    ].slice(0, 6);

    return (
        <>
            <div className="kanban-row">
                <FormField label={t('settings.kanban.name')} error={problems?.name}>
                    <Input
                        name="name"
                        autoComplete="off"
                        maxLength={columnLimits.name}
                        value={column.name}
                        onChange={(event) => onChange({ ...column, name: event.target.value })}
                    />
                </FormField>
                <FieldGroup label={t('settings.kanban.color')} error={problems?.color}>
                    {(aria) => (
                        <ColorPicker
                            {...aria}
                            options={colors}
                            value={column.color ?? accent}
                            customLabel={t('onboarding.colors.custom')}
                            onChange={(value) => {
                                const chosen = value.toLowerCase();
                                onChange({ ...column, color: chosen === accent ? null : chosen });
                            }}
                        />
                    )}
                </FieldGroup>
            </div>
            {isOptional(place) ? (
                <>
                    <FormField
                        label={
                            <>
                                {t('settings.kanban.about')}{' '}
                                <span className="text-subtle">{t('onboarding.optional')}</span>
                            </>
                        }
                        error={problems?.description}
                    >
                        <Textarea
                            name="description"
                            className="min-h-20"
                            placeholder={t(`settings.kanban.placeholders.${place}`)}
                            maxLength={columnLimits.description}
                            value={column.description}
                            onChange={(event) => onChange({ ...column, description: event.target.value })}
                        />
                    </FormField>
                    <Button variant="ghost" className="kanban-remove" onClick={onRemove}>
                        <Trash2 aria-hidden className="size-4" />
                        {t('settings.kanban.removeStage')}
                    </Button>
                </>
            ) : (
                <p className="kanban-fixed">{t('settings.kanban.fixed')}</p>
            )}
        </>
    );
}
