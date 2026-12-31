import inertia from '@inertiajs/vite';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

// The Laravel plugin refuses to start a dev server when CI is set. Vitest loads
// this file through one but never serves assets, so the check does not apply.
if (process.env.VITEST) {
    process.env.LARAVEL_BYPASS_ENV_CHECK = '1';
}

// The compiler adds a branch for every value it memoizes, which would make
// branch coverage measure its cache instead of our code. Tests run with it;
// only the coverage report is taken without it.
const measuringCoverage = process.argv.includes('--coverage');

// Third-party code kept as it came: see its README.
const vendored = 'resources/js/components/liquid-glass/**';

export default defineConfig(({ isSsrBuild }) => ({
    lint: {
        ignorePatterns: ['public/**', 'bootstrap/ssr/**', 'storage/**', 'coverage/**', '.agents/**', vendored],
        options: { denyWarnings: true, typeAware: true, typeCheck: true },
    },
    fmt: {
        printWidth: 120,
        tabWidth: 4,
        singleQuote: true,
        ignorePatterns: ['**/*.md', 'resources/views/**', '.agents/**', 'docs/**', 'lang/**', 'coverage/**', vendored],
    },
    plugins: lazyPlugins(() => [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.tsx'],
            refresh: false,
            detectTls: false,
        }),
        inertia(),
        react(),
        ...(measuringCoverage ? [] : [babel({ presets: [reactCompilerPreset()] })]),
        tailwindcss(),
    ]),
    ssr: isSsrBuild ? { noExternal: true } : undefined,
    test: {
        environment: 'jsdom',
        setupFiles: ['resources/js/test/setup.ts'],
        include: ['resources/js/**/*.test.{ts,tsx}'],
        coverage: {
            provider: 'v8',
            include: ['resources/js/{components,features,lib}/**/*.{ts,tsx}'],
            exclude: [vendored],
            thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
        },
    },
    server: {
        host: 'localhost',
        watch: { ignored: ['**/storage/**'] },
    },
}));
