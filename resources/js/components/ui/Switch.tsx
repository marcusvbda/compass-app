import { Switch as SwitchPrimitive } from 'radix-ui';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

type SwitchProps = ComponentProps<typeof SwitchPrimitive.Root> & {
    label: ReactNode;
    /** What being on, or off, means. */
    hint?: ReactNode;
};

/** Something that is on or off. The whole row turns it. */
export function Switch({ label, hint, className, ...props }: SwitchProps) {
    const id = useId();

    return (
        <div className={cn('flex min-h-11 items-center justify-between gap-4', className)}>
            <label htmlFor={id} className="grid flex-1 cursor-pointer gap-0.5">
                <span id={`${id}-label`} className="font-medium text-light">
                    {label}
                </span>
                {hint && (
                    <span id={`${id}-hint`} className="text-xs text-muted">
                        {hint}
                    </span>
                )}
            </label>
            <SwitchPrimitive.Root
                {...props}
                id={id}
                aria-labelledby={`${id}-label`}
                aria-describedby={hint ? `${id}-hint` : undefined}
                // The target is taller than what is drawn.
                className="relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-control-border bg-field transition-colors before:absolute before:-inset-2 hover:border-control-border-hover disabled:cursor-default disabled:opacity-55 data-[state=checked]:border-brand-strong data-[state=checked]:bg-brand-strong"
            >
                <SwitchPrimitive.Thumb className="block size-5 translate-x-0.75 rounded-full bg-muted transition-transform duration-200 data-[state=checked]:translate-x-5.75 data-[state=checked]:bg-on-brand motion-reduce:transition-none" />
            </SwitchPrimitive.Root>
        </div>
    );
}
