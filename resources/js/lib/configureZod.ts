import { z } from 'zod';

// Zod otherwise compiles its parsers with `new Function`, which the Content
// Security Policy refuses.
z.config({ jitless: true });
