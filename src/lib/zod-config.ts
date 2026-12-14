import { z } from 'zod';

// Zod probes for `new Function` support when an object schema is built, to compile fast parsers.
// The CSP has no 'unsafe-eval', so the probe would only raise a violation on every load.
z.config({ jitless: true });
