import { Check, Plus } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import type { ComponentProps, CSSProperties } from 'react';
import { ink, white } from '@/lib/accent';
import { contrast, parseHex } from '@/lib/color';
import { cn } from '@/lib/cn';

export interface ColorOption {
    value: string;
    label: string;
}

type ColorPickerProps = Pick<ComponentProps<'div'>, 'aria-labelledby' | 'aria-describedby'> & {
    options: readonly ColorOption[];
    /** A `#rrggbb` color: one of the options, or any other. */
    value: string;
    /** The name of the control that chooses any color. */
    customLabel: string;
    onChange: (value: string) => void;
};

const fill =
    'absolute inset-[5px] rounded-full bg-[radial-gradient(circle_at_66%_28%,color-mix(in_oklab,var(--swatch)_60%,var(--color-light)),var(--swatch)_46%,color-mix(in_oklab,var(--swatch)_70%,var(--color-shade))_104%)]';

const swatch = (value: string) =>
    ({
        '--swatch': value,
        // Whichever of the two reads better on the color.
        '--on-swatch':
            contrast(parseHex(value), ink) > contrast(parseHex(value), white)
                ? 'var(--color-ink)'
                : 'var(--color-light)',
    }) as CSSProperties;

const ring =
    'ui-swatch relative grid size-11 cursor-pointer place-items-center rounded-full border border-line text-(--on-swatch) transition-[border-color] hover:border-control-border-hover';

export function ColorPicker({ options, value, customLabel, onChange, ...aria }: ColorPickerProps) {
    const chosen = value.toLowerCase();
    const custom = !options.some((option) => option.value === chosen);

    return (
        <div className="ui-colors flex flex-wrap gap-3">
            <RadioGroup.Root {...aria} value={chosen} onValueChange={onChange} className="contents">
                {options.map((option) => (
                    <RadioGroup.Item
                        key={option.value}
                        value={option.value}
                        aria-label={option.label}
                        title={option.label}
                        style={swatch(option.value)}
                        className={cn(ring, 'data-[state=checked]:border-2 data-[state=checked]:border-light')}
                    >
                        <span aria-hidden className={fill} />
                        <RadioGroup.Indicator className="relative">
                            <Check aria-hidden className="size-4" strokeWidth={3} />
                        </RadioGroup.Indicator>
                    </RadioGroup.Item>
                ))}
            </RadioGroup.Root>
            {/* The browser's own palette, which offers any color. */}
            <span
                title={customLabel}
                style={custom ? swatch(chosen) : undefined}
                className={cn(
                    ring,
                    'has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand',
                    custom ? 'border-2 border-light' : 'border-dashed border-control-border text-text',
                )}
            >
                {custom && <span aria-hidden className={fill} />}
                {custom ? (
                    <Check aria-hidden className="relative size-4" strokeWidth={3} />
                ) : (
                    <Plus aria-hidden className="size-4" />
                )}
                <input
                    type="color"
                    aria-label={customLabel}
                    value={chosen}
                    onChange={(event) => onChange(event.target.value)}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
            </span>
        </div>
    );
}
