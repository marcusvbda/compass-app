import { Check } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type SegmentedControlProps<Value extends string> = Pick<
    ComponentProps<'div'>,
    'aria-labelledby' | 'aria-describedby'
> & {
    options: readonly { value: Value; label: string }[];
    value: Value;
    onChange: (value: Value) => void;
    /** One choice per row on a phone, for labels too long to share it. */
    stackOnPhone?: boolean;
};

/** A few exclusive choices side by side. */
export function SegmentedControl<Value extends string>({
    options,
    value,
    onChange,
    stackOnPhone,
    ...aria
}: SegmentedControlProps<Value>) {
    return (
        <RadioGroup.Root
            {...aria}
            value={value}
            onValueChange={(next) => onChange(next as Value)}
            className={cn(
                'ui-segments grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-control-border bg-field p-1',
                stackOnPhone && 'max-sm:grid-flow-row',
            )}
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
