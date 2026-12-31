import { ink, readsBetterInInk, white } from '@/lib/accent';
import { parseHex, type Rgb } from '@/lib/color';

/** The ready colors of an avatar, in the order of the picker. */
export const avatarColors = [
    { id: 'magenta', value: '#b4236e' },
    { id: 'blue', value: '#1d4ed8' },
    { id: 'green', value: '#047857' },
    { id: 'rust', value: '#9a3412' },
    { id: 'violet', value: '#6d28d9' },
    { id: 'gold', value: '#a16207' },
] as const;

/** How many of them, from the first, are given to whoever has not chosen. Changing it would repaint people. */
const assigned = 4;

/** The color of someone who has not chosen one. The same `seed` always gets the same. */
export function defaultAvatarColor(seed: string): string {
    const sum = Array.from(seed).reduce((total, character) => total + (character.codePointAt(0) ?? 0), 0);

    return avatarColors[sum % assigned].value;
}

const black: Rgb = [0, 0, 0];

const mix = (color: Rgb, other: Rgb, share: number) =>
    color.map((channel, index) => Math.round(channel + (other[index] - channel) * share)) as unknown as Rgb;

/**
 * The two ends of an avatar's gradient and the color of its letters. The whole
 * gradient leans away from the letters, so no point of it reads worse than the
 * color itself does.
 */
export function avatarPaint(color: string) {
    const rgb = parseHex(color);
    const dark = readsBetterInInk(rgb);
    const away = dark ? white : black;

    return {
        from: mix(rgb, away, 0.06),
        to: mix(rgb, away, 0.34),
        letters: dark ? ink : white,
    };
}

const channels = (color: Rgb) => `rgb(${color.join(' ')})`;

/** The same paint, as the styles of a circle. */
export function avatarStyle(color: string) {
    const { from, to, letters } = avatarPaint(color);

    return {
        backgroundImage: `linear-gradient(to bottom right, ${channels(from)}, ${channels(to)})`,
        color: channels(letters),
    };
}
