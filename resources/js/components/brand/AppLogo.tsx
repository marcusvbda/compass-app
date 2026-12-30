import { cn } from '@/lib/cn';

const sizes = {
    sm: 'text-xl',
    md: 'text-3xl',
    lg: 'text-5xl',
};

interface AppLogoProps {
    /** The application's name, from the `appName` shared prop. */
    name: string;
    size?: keyof typeof sizes;
    className?: string;
}

export function AppLogo({ name, size = 'md', className }: AppLogoProps) {
    return (
        <span
            role="img"
            aria-label={name}
            className={cn(
                'inline-block font-display font-[430] tracking-[-0.022em] whitespace-nowrap text-light',
                sizes[size],
                // After the size, which would otherwise set its own line height.
                'leading-none',
                className,
            )}
        >
            {name}
            {/* An empty inline block sits on the baseline, whatever the name's length. */}
            <span
                aria-hidden
                data-testid="logo-dot"
                className="ml-[0.055em] inline-block size-[0.2em] rounded-full bg-brand"
            />
        </span>
    );
}
