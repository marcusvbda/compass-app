import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

type CheckboxProps = ComponentProps<typeof CheckboxPrimitive.Root> & {
    label: ReactNode;
};

export function Checkbox({ label, className, ...props }: CheckboxProps) {
    const id = useId();

    return (
        <span className={cn('ui-checkbox inline-flex min-h-11 items-center gap-2.5 text-(--art-remember)', className)}>
            <CheckboxPrimitive.Root
                {...props}
                id={id}
                className="ui-checkbox-box grid size-5 shrink-0 cursor-pointer place-items-center rounded-md border border-control-border bg-field data-[state=checked]:border-brand-strong data-[state=checked]:bg-brand-strong disabled:cursor-default disabled:opacity-55"
            >
                <CheckboxPrimitive.Indicator className="text-on-brand">
                    <Check aria-hidden className="size-[0.875em]" strokeWidth={3} />
                </CheckboxPrimitive.Indicator>
            </CheckboxPrimitive.Root>
            <label htmlFor={id} className="cursor-pointer py-1">
                {label}
            </label>
        </span>
    );
}
