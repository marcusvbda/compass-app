import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, initials } from '@/components/ui/Avatar';
import { ink, white } from '@/lib/accent';
import { avatarPaint, defaultAvatarColor } from '@/lib/avatar';
import { contrast, parseHex, type Rgb } from '@/lib/color';
import { readyColors } from '@/lib/readyColors';

describe('initials', () => {
    it.each([
        ['one word', 'admin', 'AD'],
        ['two words', 'Marcos Vinícius', 'MV'],
        ['several words', 'ana maria de souza prado', 'AP'],
        ['an accent', 'Érica', 'ÉR'],
        ['an accent written apart', 'e\u0301rica', 'ÉR'],
        ['digits and symbols', '  (dev) 007 - bia_souza! ', 'DB'],
        ['symbols inside a word', "d'a2v", 'DA'],
        ['emoji', '🎉 Jô 🚀', 'JÔ'],
        ['two words of one letter', 'a b', 'AB'],
    ])('takes two letters of %s', (_, name, expected) => {
        expect(initials(name)).toBe(expected);
    });

    it('has none to give for a name without letters', () => {
        expect(initials('42 🎉')).toBe('');
    });
});

/** Every ready color, the extremes, and a sweep of the rest of the cube. */
const steps = [0, 51, 102, 118, 153, 204, 255];
const sweep = steps.flatMap((red) => steps.flatMap((green) => steps.map((blue): Rgb => [red, green, blue])));

describe('the color of an avatar', () => {
    it('keeps the letters readable over the whole gradient of any color', () => {
        for (const rgb of [...readyColors.map(({ value }) => parseHex(value)), ...sweep]) {
            const hex = `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
            const { from, to, letters } = avatarPaint(hex);
            // Both ends bound what is between them: the gradient only moves away from the letters.
            expect(Math.min(contrast(from, letters), contrast(to, letters)), hex).toBeGreaterThanOrEqual(4.5);
        }
    });

    it.each([
        ['a very light color', '#fdf6b2', ink],
        ['a very dark color', '#0a0a23', white],
    ])('writes on %s in what contrasts with it', (_, color, expected) => {
        const paint = avatarPaint(color);
        expect(paint.letters).toEqual(expected);

        const { container } = render(<Avatar name="Bia Souza" seed="b@x" color={color} />);
        const circle = container.firstElementChild as HTMLElement;
        expect(circle).toHaveTextContent('BS');
        expect(circle.style.color).toBe(`rgb(${expected.join(', ')})`);
        expect(circle.style.backgroundImage).toContain(`rgb(${paint.from.join(', ')})`);
    });

    it('gives whoever has not chosen one of the ready colors, always the same for them', () => {
        const given = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(defaultAvatarColor));

        expect(given).toEqual(new Set(readyColors.map(({ value }) => value)));
        expect(defaultAvatarColor('ana@example.com')).toBe(defaultAvatarColor('ana@example.com'));
    });
});

describe('Avatar with a photo', () => {
    it('shows it over the initials, and goes back to them when it does not load', () => {
        const { container, rerender } = render(<Avatar name="Bia Souza" seed="b@x" photo="/avatars/1?v=a" />);
        const image = () => container.querySelector('img');
        expect(image()).toHaveAttribute('src', '/avatars/1?v=a');

        fireEvent.error(image() as HTMLImageElement);
        expect(image()).not.toBeInTheDocument();
        expect(container).toHaveTextContent('BS');

        // Another photo is tried again.
        rerender(<Avatar name="Bia Souza" seed="b@x" photo="/avatars/1?v=b" />);
        expect(image()).toHaveAttribute('src', '/avatars/1?v=b');
    });
});
