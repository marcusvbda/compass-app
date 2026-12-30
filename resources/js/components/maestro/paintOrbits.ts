/** The side of the square the orbits are drawn on. */
export const orbitsSize = 1100;

const middle = orbitsSize / 2;

/**
 * Paints the rings of light around the character in the onboarding. The
 * generator is seeded, so a new color repaints the same dots.
 */
export function paintOrbits(g: CanvasRenderingContext2D, color: string) {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dot = (angle: number, radius: number, size: number) => {
        g.beginPath();
        g.arc(middle + Math.cos(angle) * radius, middle + Math.sin(angle) * radius, size, 0, 7);
        g.fill();
    };
    g.fillStyle = g.strokeStyle = color;

    for (const [radius, opacity, width] of [
        [205, 0.75, 1.6],
        [300, 0.5, 1.4],
        [398, 0.3, 1.2],
    ]) {
        g.globalAlpha = opacity;
        g.lineWidth = width;
        g.beginPath();
        g.arc(middle, middle, radius, 0, 7);
        g.stroke();
    }

    for (const [radius, count, opacity] of [
        [232, 240, 0.7],
        [345, 330, 0.75],
        [455, 420, 0.6],
        [505, 420, 0.32],
    ]) {
        for (let i = 0; i < count; i++) {
            if (random() < 0.3) {
                continue;
            }
            const distance = radius + (random() - 0.5) * 9;
            g.globalAlpha = opacity * (0.3 + random() * 0.7);
            dot((i / count) * 6.283, distance, 0.8 + random() * 1.1);
        }
    }

    for (let i = 0; i < 420; i++) {
        const angle = random() * 6.283;
        const distance = 215 + Math.pow(random(), 0.8) * 320;
        g.globalAlpha = (0.12 + random() * 0.6) * (1 - distance / 600);
        dot(angle, distance, 0.7 + random() * 1.3);
    }
}
