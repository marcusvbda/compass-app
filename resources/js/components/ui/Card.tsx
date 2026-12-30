import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

const paddings = {
    md: 'p-6',
    lg: 'p-8 sm:p-10',
};

type CardProps = Omit<ComponentProps<'section'>, 'title'> & {
    padding?: keyof typeof paddings;
    /** A short label above the title. */
    eyebrow?: ReactNode;
    title?: ReactNode;
    /** The title's heading level. A page has exactly one `h1`. */
    headingLevel?: 1 | 2;
    description?: ReactNode;
};

export function Card({
    padding = 'lg',
    eyebrow,
    title,
    headingLevel = 2,
    description,
    className,
    children,
    ...props
}: CardProps) {
    const titleId = useId();
    const Heading = headingLevel === 1 ? 'h1' : 'h2';

    return (
        <section
            aria-labelledby={title ? titleId : undefined}
            {...props}
            className={cn(
                'ui-card relative w-full rounded-2xl border border-control-border/60 bg-linear-to-br from-panel-raised to-panel shadow-2xl shadow-shade/55',
                paddings[padding],
                className,
            )}
        >
            {eyebrow && (
                <p className="ui-card-eyebrow inline-flex items-center gap-2 rounded-lg border border-brand/40 bg-brand/5 px-3 py-1 text-xs tracking-wider text-brand uppercase [&_svg]:size-[1.4em]">
                    {eyebrow}
                </p>
            )}
            {title && (
                <Heading id={titleId} className="ui-card-title mt-4 text-3xl leading-tight font-medium text-balance">
                    {title}
                </Heading>
            )}
            {description && <p className="ui-card-description mt-2 font-[350] text-muted">{description}</p>}
            {children}
        </section>
    );
}
