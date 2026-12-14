import { endpoints, type StaleGrant } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { storeId, storePath, testId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const stale: StaleGrant = {
  targetMemberId: testId(150),
  targetName: 'Jonas Weber',
  section: 'payroll',
  grant: { level: 'edit', canGrant: true },
  grantedBy: { memberId: testId(151), name: 'Lena Fischer' },
  granterGrant: { level: 'view', canGrant: false },
  reason: 'EXCEEDS_OWN_LEVEL',
};

function renderReview(list: StaleGrant[] = [stale]) {
  const puts: { url: string; body: unknown }[] = [];
  server.use(
    http.get(endpointUrl(endpoints.permissions.review), () => HttpResponse.json(list)),
    http.put(endpointUrl(endpoints.permissions.putForMember), async ({ request }) => {
      puts.push({ url: new URL(request.url).pathname, body: await request.json() });
      return HttpResponse.json({
        memberId: stale.targetMemberId,
        storeId,
        role: 'manager',
        grants: [],
      });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('permissions-review'),
    session: 'authenticated',
  });
  return { puts, user: userEvent.setup() };
}

describe('permission review', () => {
  test('revoke sends the grant reduced to what the giver holds now', async () => {
    const { puts, user } = renderReview();
    await screen.findByText('Jonas Weber');
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${t('app:permissionReview.revoke')}`) }),
    );
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.url).toContain(`/members/${stale.targetMemberId}/permissions`);
    expect(puts[0]?.body).toEqual({
      grants: [{ section: 'payroll', level: 'view', canGrant: false }],
    });
  });

  test('keep dismisses the row locally without writing', async () => {
    const { puts, user } = renderReview();
    await screen.findByText('Jonas Weber');
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${t('app:permissionReview.keep')}`) }),
    );
    expect(screen.queryByText('Jonas Weber')).not.toBeInTheDocument();
    expect(screen.getByText(t('app:permissionReview.empty'))).toBeInTheDocument();
    expect(puts).toHaveLength(0);
  });

  test('an empty list says there is nothing to review', async () => {
    renderReview([]);
    expect(await screen.findByText(t('app:permissionReview.empty'))).toBeInTheDocument();
  });
});
