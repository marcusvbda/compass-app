import { cn } from '@/lib/cn';

const tones = [
    'from-(--art-avatar-1) to-(--art-avatar-1-deep)',
    'from-(--art-avatar-2) to-(--art-avatar-2-deep)',
    'from-(--art-avatar-3) to-(--art-avatar-3-deep)',
    'from-(--art-avatar-4) to-(--art-avatar-4-deep)',
];

/** The first letters of the first and last names. */
export function initials(name: string) {
    const words = name.trim().split(/\s+/);
    const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;

    return picked
        .map((word) => Array.from(word)[0] ?? '')
        .join('')
        .toLocaleUpperCase('pt-BR');
}

/** A person without a picture. The same `seed` always gets the same color. */
export function Avatar({ name, seed, className }: { name: string; seed: string; className?: string }) {
    const sum = Array.from(seed).reduce((total, character) => total + (character.codePointAt(0) ?? 0), 0);

    return (
        <span
            aria-hidden
            className={cn(
                'grid size-12 shrink-0 place-items-center rounded-full bg-linear-to-br text-base font-medium text-light',
                tones[sum % tones.length],
                className,
            )}
        >
            {initials(name)}
        </span>
    );
}
