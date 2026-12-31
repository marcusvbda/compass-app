import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

interface StepperProps {
    steps: readonly { id: string; label: string }[];
    /** The index of the step being filled in. */
    current: number;
    /** The name of the navigation. */
    label: string;
    /** Such as "Step 1 of 5", for screens too narrow for the whole list. */
    position: string;
    /** Returns to a finished step. Without it, no step can be chosen. */
    onSelect?: (index: number) => void;
    /** Whether the current step is finished too, as on a success screen. */
    complete?: boolean;
    className?: string;
}

const states = {
    done: { item: 'text-text', mark: 'border-brand text-brand' },
    current: {
        item: 'font-medium text-light',
        mark: 'border-brand text-brand shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand-strong)_16%,transparent),0_0_16px_color-mix(in_srgb,var(--color-brand-strong)_45%,transparent)]',
    },
    next: { item: 'text-subtle', mark: 'border-control-border' },
};

export function Stepper({ steps, current, label, position, onSelect, complete = false, className }: StepperProps) {
    return (
        <nav aria-label={label} className={cn('min-w-0', className)}>
            <ol className="hidden items-center text-[0.8125rem] md:flex">
                {steps.map((step, index) => {
                    const state =
                        index < current || (complete && index === current)
                            ? 'done'
                            : index === current
                              ? 'current'
                              : 'next';
                    const selectable = state === 'done' && onSelect !== undefined;
                    const Item = selectable ? 'button' : 'span';
                    // Narrower screens name only the current step.
                    const name = cn(index !== current && 'max-xl:sr-only');

                    return (
                        <li
                            key={step.id}
                            data-state={state}
                            aria-current={index === current ? 'step' : undefined}
                            className={cn('flex items-center', states[state].item)}
                        >
                            {index > 0 && (
                                <span
                                    aria-hidden
                                    className={cn(
                                        'mx-2 h-px w-5 transition-colors duration-500 xl:mx-3 xl:w-7',
                                        index <= current ? 'bg-brand' : 'bg-line',
                                    )}
                                />
                            )}
                            <Item
                                {...(selectable && { type: 'button', onClick: () => onSelect(index) })}
                                className={cn(
                                    'flex min-h-11 items-center gap-2 rounded-lg',
                                    selectable && 'cursor-pointer hover:text-light',
                                )}
                            >
                                <span
                                    aria-hidden
                                    className={cn(
                                        'grid size-6.5 place-items-center rounded-full border text-xs tabular-nums transition-[border-color,color,box-shadow] duration-500',
                                        states[state].mark,
                                    )}
                                >
                                    {state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
                                </span>
                                <span className={name}>{step.label}</span>
                            </Item>
                        </li>
                    );
                })}
            </ol>
            <div className="ml-auto w-full max-w-42 text-right text-xs text-muted md:hidden">
                {position} <b className="font-medium text-light">{steps[current].label}</b>
                <span aria-hidden className="mt-1.5 grid auto-cols-fr grid-flow-col gap-1">
                    {steps.map((step, index) => (
                        <i
                            key={step.id}
                            className={cn(
                                'h-0.75 rounded-full transition-colors duration-500',
                                index <= current ? 'bg-brand' : 'bg-line',
                            )}
                        />
                    ))}
                </span>
            </div>
        </nav>
    );
}
