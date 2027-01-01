import { useTranslation } from 'react-i18next';
import { Stepper } from '@/components/ui/Stepper';

/** Every step of the onboarding. The last is its success screen. */
export const setupSteps = ['workspace', 'maestro', 'autonomy', 'you', 'team', 'ready'] as const;

interface SetupStepperProps {
    current: number;
    complete?: boolean;
    onSelect?: (index: number) => void;
}

export function SetupStepper({ current, complete, onSelect }: SetupStepperProps) {
    const { t } = useTranslation();

    return (
        <Stepper
            steps={setupSteps.map((name) => ({ id: name, label: t(`onboarding.steps.${name}`) }))}
            current={current}
            complete={complete}
            label={t('onboarding.steps.label')}
            position={t('onboarding.steps.position', { current: current + 1, total: setupSteps.length })}
            onSelect={onSelect}
        />
    );
}
