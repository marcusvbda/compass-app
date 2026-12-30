import { Check, Plus } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { drawing } from '@/features/onboarding/eyePlacement';
import type { MaestroValues } from '@/features/onboarding/schemas';

const builtIn = ['ball', 'fox', 'chameleon'] as const;

const tile =
    'onboarding-shape relative grid cursor-pointer place-items-center rounded-2xl border border-control-border bg-field transition-[border-color,box-shadow] hover:border-control-border-hover data-[state=checked]:border-brand data-[state=checked]:shadow-[0_0_0_1px_var(--color-brand),0_0_1.25rem_color-mix(in_srgb,var(--color-brand-strong)_34%,transparent)]';

function Tick() {
    return (
        <RadioGroup.Indicator className="absolute -top-2 -right-2 grid size-5.5 place-items-center rounded-full bg-brand-strong text-on-brand">
            <Check aria-hidden className="size-3" strokeWidth={3} />
        </RadioGroup.Indicator>
    );
}

type ShapePickerProps = Pick<ComponentProps<'div'>, 'aria-labelledby' | 'aria-describedby'> & {
    values: MaestroValues;
    onChange: (shape: MaestroValues['shape']) => void;
    /** Opens the upload of an own drawing. */
    onUpload: () => void;
};

export function ShapePicker({ values, onChange, onUpload, ...aria }: ShapePickerProps) {
    const { t } = useTranslation();
    const { own, eyeColor } = values;

    return (
        <>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                <RadioGroup.Root
                    {...aria}
                    value={values.shape}
                    onValueChange={(shape) => onChange(shape as MaestroValues['shape'])}
                    className="contents"
                >
                    {builtIn.map((shape) => (
                        <RadioGroup.Item
                            key={shape}
                            value={shape}
                            aria-label={t(`onboarding.maestro.shapes.${shape}`)}
                            className={tile}
                        >
                            <span aria-hidden className="onboarding-shape-art">
                                <MaestroCharacter
                                    still
                                    conducts={false}
                                    eyeColor={eyeColor}
                                    {...drawing(values, shape)}
                                />
                            </span>
                            <Tick />
                        </RadioGroup.Item>
                    ))}
                    {own && (
                        <RadioGroup.Item value="own" aria-label={t('onboarding.maestro.shapes.own')} className={tile}>
                            <span aria-hidden className="onboarding-shape-art">
                                <MaestroCharacter
                                    still
                                    conducts={false}
                                    eyeColor={eyeColor}
                                    {...drawing(values, 'own')}
                                />
                            </span>
                            <Tick />
                        </RadioGroup.Item>
                    )}
                </RadioGroup.Root>
                {/* Not a choice until there is a drawing: arrowing onto it must not open a dialog. */}
                {!own && (
                    <button
                        type="button"
                        onClick={onUpload}
                        className="onboarding-shape grid cursor-pointer content-center justify-items-center gap-1.5 rounded-2xl border border-dashed border-control-border bg-field p-1 text-center text-xs leading-tight text-muted hover:border-control-border-hover hover:text-light"
                    >
                        <Plus aria-hidden className="size-5 text-text" />
                        {t('onboarding.maestro.shapes.own')}
                    </button>
                )}
            </div>
            {own && (
                <button
                    type="button"
                    onClick={onUpload}
                    className="mt-1 min-h-11 cursor-pointer text-sm text-brand underline-offset-4 hover:underline"
                >
                    {t('onboarding.maestro.own.edit')}
                </button>
            )}
        </>
    );
}
