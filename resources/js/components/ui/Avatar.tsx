import { useState } from 'react';
import { avatarStyle, defaultAvatarColor } from '@/lib/avatar';
import { cn } from '@/lib/cn';
import { letters } from '@/lib/personName';

/** Two letters: the first of the first and last names, or the first two of a single one. */
export function initials(name: string) {
    const words = name
        .split(/\s+/)
        .map(letters)
        .filter((word) => word.length > 0);
    const picked = words.length > 1 ? [words[0][0], words[words.length - 1][0]] : (words[0] ?? []).slice(0, 2);

    return picked.join('').toLocaleUpperCase('pt-BR');
}

interface AvatarProps {
    name: string;
    /** Chooses the color of someone who has not: the same one always gets the same. */
    seed: string;
    /** The `#rrggbb` color the person picked. */
    color?: string | null;
    /** The address of their photo, which stands in for the initials. */
    photo?: string | null;
    className?: string;
}

/** A person, or a workspace: the image, or the initials over the color. */
export function Avatar({ name, seed, color, photo, className }: AvatarProps) {
    // By address, so that another photo is tried again.
    const [broken, setBroken] = useState<string | null>(null);

    return (
        <span
            aria-hidden
            style={avatarStyle(color ?? defaultAvatarColor(seed))}
            className={cn(
                'relative grid size-12 shrink-0 place-items-center rounded-full text-base font-medium',
                className,
            )}
        >
            {/* A workspace may have a name with no letter in it: its start stands in. */}
            {initials(name) || Array.from(name.trim()).slice(0, 2).join('')}
            {photo && broken !== photo && (
                <img
                    src={photo}
                    alt=""
                    onError={() => setBroken(photo)}
                    className="absolute inset-0 size-full rounded-full object-cover"
                />
            )}
        </span>
    );
}
