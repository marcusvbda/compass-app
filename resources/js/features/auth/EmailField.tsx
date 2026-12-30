import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { useMediaQuery } from '@/lib/useMediaQuery';

interface EmailFieldProps {
    value: string;
    error: string | undefined;
    onChange: (value: string) => void;
    readOnly: boolean;
    /** Takes focus on a device with a mouse, where no keyboard would cover the page. */
    autoFocus?: boolean;
}

export function EmailField({ value, error, onChange, readOnly, autoFocus = false }: EmailFieldProps) {
    const { t } = useTranslation();
    const pointer = useMediaQuery('(hover: hover) and (pointer: fine)');

    return (
        <FormField label={t('auth.fields.email')} error={error}>
            <Input
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                placeholder={t('auth.fields.emailPlaceholder')}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                readOnly={readOnly}
                autoFocus={autoFocus && pointer}
            />
        </FormField>
    );
}
