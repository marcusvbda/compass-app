import { Slider as SliderPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SliderStop {
    label: string;
    icon: ReactNode;
}

interface SliderProps {
    label: string;
    value: number;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    /**
     * Named positions, shown above the track. The value is then the index of one
     * of them, and `min`, `max`, and `step` do not apply.
     */
    stops?: readonly SliderStop[];
    /** One amount shared in two: the track after the thumb is the other part. The label is only heard. */
    halves?: boolean;
    onChange: (value: number) => void;
}

export function Slider({ label, value, min = 0, max = 100, step = 1, disabled, stops, halves, onChange }: SliderProps) {
    const root = (
        <SliderPrimitive.Root
            value={[value]}
            min={stops ? 0 : min}
            max={stops ? stops.length - 1 : max}
            step={stops ? 1 : step}
            disabled={disabled}
            onValueChange={([next]) => onChange(next)}
            className={cn(
                'relative flex touch-none items-center select-none data-disabled:opacity-40',
                // The thumb's center then falls under the middle of the first and last stops.
                stops ? 'mx-[calc(10%-0.75rem)] h-11' : halves ? 'h-11' : 'h-7',
            )}
        >
            <SliderPrimitive.Track
                className={cn(
                    'relative grow rounded-full',
                    halves ? 'h-4 bg-[color-mix(in_srgb,var(--color-brand)_28%,var(--color-light))]' : 'bg-line',
                    stops ? 'h-1.5' : !halves && 'h-1',
                )}
            >
                <SliderPrimitive.Range
                    className={cn(
                        'absolute h-full rounded-full bg-brand',
                        stops && 'shadow-[0_0_0.75rem_color-mix(in_srgb,var(--color-brand-strong)_70%,transparent)]',
                    )}
                />
            </SliderPrimitive.Track>
            <SliderPrimitive.Thumb
                aria-label={label}
                aria-valuetext={stops?.[value]?.label}
                // Small to look at, comfortable to touch.
                className={cn(
                    'relative block cursor-pointer rounded-full after:absolute after:-inset-3',
                    halves &&
                        'size-9 border-4 border-panel bg-light shadow-[0_0_1rem_color-mix(in_srgb,var(--color-brand-strong)_60%,transparent)]',
                    stops
                        ? 'size-6 border-4 border-brand bg-light shadow-[0_0_1rem_color-mix(in_srgb,var(--color-brand-strong)_75%,transparent)]'
                        : !halves && 'size-4 border-2 border-brand bg-panel',
                )}
            />
        </SliderPrimitive.Root>
    );

    if (halves) {
        return root;
    }
    if (!stops) {
        return (
            <div className="min-w-0 text-xs">
                <span aria-hidden className="text-muted">
                    {label}
                </span>
                {root}
            </div>
        );
    }

    return (
        <div className="min-w-0">
            {/* For a pointer. The keyboard and screen readers use the thumb, which says the stop's name. */}
            <div aria-hidden className="grid auto-cols-fr grid-flow-col">
                {stops.map((stop, index) => (
                    <button
                        key={stop.label}
                        type="button"
                        tabIndex={-1}
                        disabled={disabled}
                        data-state={index === value ? 'checked' : 'unchecked'}
                        onClick={() => onChange(index)}
                        className="flex min-h-14 min-w-0 cursor-pointer flex-col items-center gap-2 text-[0.625rem] text-muted transition-colors hover:text-light data-[state=checked]:font-medium data-[state=checked]:text-light min-[23rem]:text-xs sm:text-[0.8125rem] [&_svg]:size-6"
                    >
                        {stop.icon}
                        {stop.label}
                    </button>
                ))}
            </div>
            {root}
        </div>
    );
}
