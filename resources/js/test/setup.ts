import '@testing-library/jest-dom/vitest';
import '../i18n';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vite-plus/test';

afterEach(cleanup);
