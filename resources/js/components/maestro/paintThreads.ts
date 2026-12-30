/** The side of the square the woven light is drawn on. */
export const threadsSize = 1200;

/**
 * Paints the woven light behind the character. The generator is seeded, so the
 * picture is the same on every load.
 */
export function paintThreads(g: CanvasRenderingContext2D, color: string) {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = color;

    // Short strokes on a grid, denser towards the middle.
    for (let i = 0; i < 2600; i++) {
        const angle = random() * 6.283;
        const radius = Math.pow(random(), 0.6) * 350;
        const fade = Math.max(0, 1 - radius / 380);
        const flat = random() < 0.74;
        const x = Math.round((590 + Math.cos(angle) * radius) / 7) * 7;
        const y = Math.round((580 + Math.sin(angle) * radius) / 7) * 7;
        const count = (3 + random() * 16) | 0;
        const opacity = (0.2 + Math.pow(random(), 1.7) * 0.95) * fade;

        for (let j = 0; j < count; j++) {
            g.globalAlpha = opacity * (0.25 + random() * 0.75);
            const step = j * 5;
            g.fillRect(flat ? x + step : x, flat ? y : y + step, flat ? 3 : 1.6, flat ? 1.6 : 3);
        }
    }

    // Two dotted arcs, brighter at the sides.
    for (const [radius, count, opacity] of [
        [514, 360, 0.6],
        [568, 300, 0.38],
    ]) {
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * 6.283;
            const side = Math.pow(Math.abs(Math.cos(angle)), 1.6);
            const dot = 1.4 + random() * 1.4;

            if (random() < 0.22) {
                continue;
            }

            g.globalAlpha = opacity * side * (0.35 + random() * 0.65);
            g.beginPath();
            g.arc(
                600 + Math.cos(angle) * (radius + random() * 5),
                600 + Math.sin(angle) * (radius + random() * 5),
                dot * 0.8,
                0,
                7,
            );
            g.fill();
        }
    }

    // Loose specks, and a haze on the floor.
    for (let i = 0; i < 420; i++) {
        const x = random() * threadsSize;
        const y = random() * threadsSize;
        const radius = Math.hypot(x - 600, y - 600);

        if (radius > 590) {
            continue;
        }

        g.globalAlpha = (0.15 + random() * 0.6) * (1 - radius / 640) * (y < 160 ? 0.25 : 1);
        const dot = 1 + random() * 2;
        g.fillRect(x, y, dot, dot);
    }

    for (let i = 0; i < 700; i++) {
        const x = 80 + random() * 1040;
        const y = 960 + (random() + random() - 1) * 90;
        g.globalAlpha = random() * 0.32 * (1 - Math.abs(x - 600) / 560);
        g.fillRect(x, y, 1.6, 1.6);
    }
}
