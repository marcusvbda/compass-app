import { Link } from '@inertiajs/react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const variants = {
    default: 'text-brand',
    muted: 'text-muted hover:text-light',
};

type TextLinkProps = ComponentProps<typeof Link> & {
    variant?: keyof typeof variants;
};

/** A link to another page. An action that changes data is a `Button`. */
export function TextLink({ variant = 'default', className, ...props }: TextLinkProps) {
    return <Link {...props} className={cn('underline-offset-4 hover:underline', variants[variant], className)} />;
}
