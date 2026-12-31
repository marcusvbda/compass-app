import '@testing-library/jest-dom/vitest';
import '../i18n';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vite-plus/test';

// jsdom lays nothing out, and Radix measures its checkbox. Without a DOM, the
// tests that read files need no stub.
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// The toasts measure themselves apart from what is moving. Here nothing moves.
if (typeof Element !== 'undefined' && !('getAnimations' in Element.prototype)) {
    Object.assign(Element.prototype, { getAnimations: () => [] });
}

afterEach(cleanup);

// jsdom hides every popover and cannot show one, so the menus and popovers would be out of reach.
if (typeof document !== 'undefined') {
    const popovers = document.createElement('style');
    popovers.textContent = '[popover] { display: block }';
    document.head.append(popovers);
}
