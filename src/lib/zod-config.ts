import { z } from 'zod';

// Zod probes for `new Function` support on the first object parse to compile fast parsers.
// The CSP has no 'unsafe-eval', so the probe would only raise a violation on every load.
z.config({ jitless: true });
