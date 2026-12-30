import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const variants = {
    info: { icon: Info, role: 'status', className: 'border-control-border text-text' },
    success: { icon: CircleCheck, role: 'status', className: 'border-success/50 text-success' },
    error: { icon: CircleAlert, role: 'alert', className: 'border-danger/50 text-danger' },
};

type AlertProps = ComponentProps<'div'> & {
    variant?: keyof typeof variants;
};

export function Alert({ variant = 'info', className, children, ...props }: AlertProps) {
    const { icon: Icon, role, className: variantClassName } = variants[variant];

    return (
        <div
            {...props}
            role={role}
            className={cn(
                'flex items-start gap-2.5 rounded-xl border bg-field p-3.5 text-sm',
                variantClassName,
                className,
            )}
        >
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <div>{children}</div>
        </div>
    );
}
