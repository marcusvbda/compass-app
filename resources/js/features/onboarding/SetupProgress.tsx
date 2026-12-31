import { Check, Circle } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';

export interface ProgressLine {
    id: string;
    label: string;
    state: 'done' | 'active' | 'waiting';
}

interface SetupProgressProps {
    /** The maestro, at work. */
    character: ReactNode;
    title: string;
    heading?: Ref<HTMLHeadingElement>;
    lines: ProgressLine[];
    children?: ReactNode;
}

/** What is shown while the workspace is being made. Each line is what really happened. */
export function SetupProgress({ character, title, heading, lines, children }: SetupProgressProps) {
    const { t } = useTranslation();

    return (
        <main className="onboarding-panel" data-layout="centered">
            {character}
            <h1 ref={heading} tabIndex={-1} className="relative mt-4 text-2xl font-medium text-balance outline-none">
                {title}
            </h1>
            <ul aria-live="polite" className="mt-5 grid gap-3 text-left">
                {lines.map((line) => (
                    <li
                        key={line.id}
                        data-state={line.state}
                        className={cn('flex items-center gap-3', line.state === 'waiting' && 'text-subtle')}
                    >
                        <span aria-hidden className="grid size-5 place-items-center">
                            {line.state === 'done' && <Check className="size-5 text-brand" strokeWidth={3} />}
                            {line.state === 'active' && <Spinner />}
                            {line.state === 'waiting' && <Circle className="size-4" />}
                        </span>
                        {line.label}
                        <span className="sr-only">{t(`onboarding.creation.states.${line.state}`)}</span>
                    </li>
                ))}
            </ul>
            {children}
        </main>
    );
}
