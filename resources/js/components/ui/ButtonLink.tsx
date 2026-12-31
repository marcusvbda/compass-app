import { Link } from '@inertiajs/react';
import type { ComponentProps, ReactNode } from 'react';
import { type ButtonVariant, buttonStyles } from '@/components/ui/buttonStyles';
import { cn } from '@/lib/cn';

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, 'size'> & {
    variant?: ButtonVariant;
    /** As tall as a form's main button, or as one beside a line of text. */
    size?: 'md' | 'lg';
    trailingIcon?: ReactNode;
};

/** A link to another page that carries the weight of a button. */
export function ButtonLink({
    variant = 'primary',
    size = 'lg',
    trailingIcon,
    className,
    children,
    ...props
}: ButtonLinkProps) {
    return (
        <Link {...props} className={cn(buttonStyles(variant, size), className)}>
            {children}
            {trailingIcon && (
                <span aria-hidden className="ui-button-trailing absolute right-5">
                    {trailingIcon}
                </span>
            )}
        </Link>
    );
}
