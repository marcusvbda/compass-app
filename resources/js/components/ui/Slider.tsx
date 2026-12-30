import { Slider as SliderPrimitive } from 'radix-ui';

interface SliderProps {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    onChange: (value: number) => void;
}

export function Slider({ label, value, min, max, step = 1, onChange }: SliderProps) {
    return (
        <div className="grid grid-cols-[6rem_1fr] items-center gap-3 text-sm">
            <span aria-hidden className="text-muted">
                {label}
            </span>
            <SliderPrimitive.Root
                value={[value]}
                min={min}
                max={max}
                step={step}
                onValueChange={([next]) => onChange(next)}
                className="relative flex h-11 touch-none items-center select-none"
            >
                <SliderPrimitive.Track className="relative h-1 grow rounded-full bg-line">
                    <SliderPrimitive.Range className="absolute h-full rounded-full bg-brand" />
                </SliderPrimitive.Track>
                <SliderPrimitive.Thumb
                    aria-label={label}
                    className="block size-5 cursor-pointer rounded-full border-2 border-brand bg-panel"
                />
            </SliderPrimitive.Root>
        </div>
    );
}
