import { z } from 'zod';
import { expect, test } from 'vitest';
import './zod-config';

test('zod parses without generating code at runtime', () => {
  expect(z.config().jitless).toBe(true);
});
