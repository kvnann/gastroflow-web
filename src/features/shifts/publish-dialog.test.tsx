import { endpoints, type PublishPreview } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { defined, testId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderPlan } from '@/test/plan';
import { testPlan, testView } from '@/test/shifts';
import { t } from '@/test/translate';

const weekOne = testPlan({ id: testId(300), weekStart: '2026-12-14', version: 4 });
const weekTwo = testPlan({ id: testId(301), weekStart: '2026-12-21', version: 7 });

function preview(plan: typeof weekOne, hard: number): PublishPreview {
  return {
    plan,
    shiftCount: 12,
    openShiftCount: 2,
    workMinutes: 450,
    hardViolationCount: hard,
    softViolationCount: 1,
    members: [
      {
        memberId: testId(401),
        firstName: 'Lena',
        lastName: 'Hoffmann',
        shiftCount: 1,
        workMinutes: 450,
      },
    ],
  };
}

function setup(options: { published?: unknown[]; role?: 'manager' | 'worker' } = {}) {
  const posted: unknown[] = [];
  server.use(
    http.get(endpointUrl(endpoints.shiftPlans.publishPreview), ({ params }) =>
      HttpResponse.json(params.planId === weekTwo.id ? preview(weekTwo, 2) : preview(weekOne, 0)),
    ),
    http.post(endpointUrl(endpoints.shiftPlans.publish), async ({ request }) => {
      const body = (await request.json()) as { plans: { id: string }[] };
      posted.push(body);
      return options.published
        ? HttpResponse.json({ code: 'VERSION_CONFLICT', message: '' }, { status: 409 })
        : HttpResponse.json({ plans: [{ ...weekOne, status: 'published' }] });
    }),
  );
  const rendered = renderPlan({
    view: testView({ plans: [weekOne, weekTwo] }),
    ...(options.role ? { role: options.role } : {}),
  });
  return { ...rendered, posted };
}

async function openDialog(user: ReturnType<typeof setup>['user']) {
  await user.click(await screen.findByRole('button', { name: t('shifts:publish.action') }));
  return screen.findByRole('dialog');
}

describe('publish dialog', () => {
  test('is disabled while a selected week has violations and enabled after deselecting it', async () => {
    const { user } = setup();
    const dialog = await openDialog(user);
    const publish = within(dialog).getByRole('button', { name: t('shifts:publish.confirm') });
    await waitFor(() => {
      expect(within(dialog).getAllByText(/12 /)).toHaveLength(2);
    });
    expect(publish).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: t('app:publish.resolve', { count: 2 }) }),
    ).toBeVisible();
    const boxes = within(dialog).getAllByRole('checkbox');
    await user.click(defined(boxes[1]));
    expect(publish).toBeEnabled();
  });

  test('sends the selected plans with the versions of their previews', async () => {
    const { user, posted } = setup();
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(within(dialog).getAllByText(/12 /)).toHaveLength(2);
    });
    await user.click(defined(within(dialog).getAllByRole('checkbox')[1]));
    await user.click(within(dialog).getByRole('button', { name: t('shifts:publish.confirm') }));
    await waitFor(() => {
      expect(posted).toEqual([{ plans: [{ id: weekOne.id, version: 4 }] }]);
    });
    expect(await screen.findByText(t('shifts:publish.success'))).toBeVisible();
  });

  test('a version conflict reloads the previews and keeps the dialog open', async () => {
    const { user, posted } = setup({ published: [] });
    const dialog = await openDialog(user);
    await waitFor(() => {
      expect(within(dialog).getAllByText(/12 /)).toHaveLength(2);
    });
    await user.click(defined(within(dialog).getAllByRole('checkbox')[1]));
    await user.click(within(dialog).getByRole('button', { name: t('shifts:publish.confirm') }));
    expect(await within(dialog).findByText(t('app:publish.conflict'))).toBeVisible();
    expect(posted).toHaveLength(1);
  });

  test('workers have no publish button', async () => {
    setup({ role: 'worker' });
    await screen.findByText(t('app:shiftPlan.noPublishedWeeks'));
    expect(screen.queryByRole('button', { name: t('shifts:publish.action') })).toBeNull();
  });
});
