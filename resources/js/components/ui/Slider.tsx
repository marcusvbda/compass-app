import { Slider as SliderPrimitive } from 'radix-ui';

interface SliderProps {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    disabled?: boolean;
    onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step = 1, disabled, onChange }: SliderProps) {
    return (
        <div className="min-w-0 text-xs">
            <span aria-hidden className="text-muted">
                {label}
            </span>
            <SliderPrimitive.Root
                value={[value]}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                onValueChange={([next]) => onChange(next)}
                className="relative flex h-7 touch-none items-center select-none data-disabled:opacity-40"
            >
                <SliderPrimitive.Track className="relative h-1 grow rounded-full bg-line">
                    <SliderPrimitive.Range className="absolute h-full rounded-full bg-brand" />
                </SliderPrimitive.Track>
                <SliderPrimitive.Thumb
                    aria-label={label}
                    // Small to look at, comfortable to touch.
                    className="relative block size-4 cursor-pointer rounded-full border-2 border-brand bg-panel after:absolute after:-inset-3"
                />
            </SliderPrimitive.Root>
        </div>
    );
}
