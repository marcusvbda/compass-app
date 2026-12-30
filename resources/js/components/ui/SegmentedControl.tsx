import { Check } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import type { ComponentProps } from 'react';

type SegmentedControlProps<Value extends string> = Pick<
    ComponentProps<'div'>,
    'aria-labelledby' | 'aria-describedby'
> & {
    options: readonly { value: Value; label: string }[];
    value: Value;
    onChange: (value: Value) => void;
};

/** A few exclusive choices side by side. */
export function SegmentedControl<Value extends string>({
    options,
    value,
    onChange,
    ...aria
}: SegmentedControlProps<Value>) {
    return (
        <RadioGroup.Root
            {...aria}
            value={value}
            onValueChange={(next) => onChange(next as Value)}
            className="ui-segments grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-control-border bg-field p-1"
        >
            {options.map((option) => (
                <RadioGroup.Item
                    key={option.value}
                    value={option.value}
                    className="ui-segment flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-1 text-sm text-muted transition-colors hover:text-light data-[state=checked]:bg-brand-strong data-[state=checked]:font-medium data-[state=checked]:text-on-brand"
                >
                    <RadioGroup.Indicator>
                        <Check aria-hidden className="size-3.5" strokeWidth={3} />
                    </RadioGroup.Indicator>
                    {option.label}
                </RadioGroup.Item>
            ))}
        </RadioGroup.Root>
    );
}
