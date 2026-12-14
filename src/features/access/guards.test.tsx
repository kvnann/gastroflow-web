import { endpoints } from '@kvnann/gastroflow-contracts';
import { waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { storePath } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';

describe('requireStoreOwner', () => {
  test('a store the user cannot see sends the owner-only page to the landing', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath('permissions-review'),
      session: 'authenticated',
    });
    // Registered after the preset handlers so it wins over their owner permissions.
    server.use(
      http.get(endpointUrl(endpoints.permissions.mine), () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: 'missing' }, { status: 404 }),
      ),
    );
    await waitFor(() => {
      expect(location()).not.toContain('permissions-review');
    });
  });
});
