import { Link } from '@inertiajs/react';
import type { ComponentProps, ReactNode } from 'react';
import { type ButtonVariant, buttonStyles } from '@/components/ui/buttonStyles';
import { cn } from '@/lib/cn';

type ButtonLinkProps = ComponentProps<typeof Link> & {
    variant?: ButtonVariant;
    trailingIcon?: ReactNode;
};

/** A link to another page that carries the weight of a button. */
export function ButtonLink({ variant = 'primary', trailingIcon, className, children, ...props }: ButtonLinkProps) {
    return (
        <Link {...props} className={cn(buttonStyles(variant, 'lg'), className)}>
            {children}
            {trailingIcon && (
                <span aria-hidden className="ui-button-trailing absolute right-5">
                    {trailingIcon}
                </span>
            )}
        </Link>
    );
}
