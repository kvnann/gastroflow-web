import { endpoints } from '@kvnann/gastroflow-contracts';
import { surchargePresets } from '@kvnann/gastroflow-domain';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { okBusiness, storePath, testId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { testSurchargeSet } from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';
import { t } from '@/test/translate';

function setup(
  options: { manager?: 'view' | 'edit'; rules?: ReturnType<typeof testSurchargeSet> } = {},
) {
  const bodies: unknown[] = [];
  let current = options.rules ?? testSurchargeSet();
  renderPayroll({
    route: storePath('payroll/surcharges'),
    ...(options.manager ? { manager: options.manager } : {}),
    handlers: [
      okBusiness(),
      http.get(endpointUrl(endpoints.surchargeRules.get), () => HttpResponse.json(current)),
      http.put(endpointUrl(endpoints.surchargeRules.put), async ({ request }) => {
        const body = (await request.json()) as { rules: object[]; version: number };
        bodies.push(body);
        current = {
          ...current,
          version: body.version + 1,
          rules: body.rules.map((rule, index) => ({ ...rule, id: testId(5000 + index) })) as never,
        };
        return HttpResponse.json(current);
      }),
    ],
  });
  return { bodies, user: userEvent.setup() };
}

describe('surcharge editor', () => {
  test('the German template fills exactly the nine preset rows and saving sends the version', async () => {
    const { bodies, user } = setup();
    await user.click(
      await screen.findByRole('button', { name: t('payroll:surcharges.applyPreset') }),
    );
    const percents = await screen.findAllByLabelText(
      new RegExp(`^${t('app:payroll.surchargeEditor.percent')} \\d+$`),
    );
    expect(percents.map((input) => (input as HTMLInputElement).value)).toEqual([
      '25',
      '40',
      '50',
      '125',
      '150',
      '150',
      '150',
      '150',
      '125',
    ]);
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      rules: surchargePresets('DE', new Date().toISOString().slice(0, 10)),
      version: 0,
    });
  });

  test('applying the template over existing rows asks first; a decimal percent is sent as 2550', async () => {
    const preset = surchargePresets('DE', '2026-12-01')[0];
    if (!preset) throw new Error('no preset');
    const { bodies, user } = setup({
      rules: testSurchargeSet({ version: 2, rules: [{ ...preset, id: testId(1) }] }),
    });
    const percent = await screen.findByLabelText(`${t('app:payroll.surchargeEditor.percent')} 1`);
    await user.clear(percent);
    await user.type(percent, '25,5');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(
      (bodies[0] as { rules: { basisPoints: number }[]; version: number }).rules[0]?.basisPoints,
    ).toBe(2550);
    expect((bodies[0] as { version: number }).version).toBe(2);
    await user.click(screen.getByRole('button', { name: t('payroll:surcharges.applyPreset') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('app:payroll.surchargeEditor.presetConfirm'))).toBeVisible();
  });

  test('a special day row without a date is refused before sending', async () => {
    const { bodies, user } = setup();
    await user.click(
      await screen.findByRole('button', { name: t('app:payroll.surchargeEditor.add') }),
    );
    await user.selectOptions(
      screen.getByLabelText(`${t('app:payroll.surchargeEditor.kind')} 1`),
      'special_day',
    );
    await user.type(screen.getByLabelText(`${t('app:payroll.surchargeEditor.percent')} 1`), '150');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByText(t('app:payroll.surchargeEditor.dateRequired'))).toBeVisible();
    expect(bodies).toHaveLength(0);
  });

  test('a viewer sees the rules without editing controls', async () => {
    const preset = surchargePresets('DE', '2026-12-01')[0];
    if (!preset) throw new Error('no preset');
    setup({
      manager: 'view',
      rules: testSurchargeSet({ version: 1, rules: [{ ...preset, id: testId(1) }] }),
    });
    expect(
      await screen.findByLabelText(`${t('app:payroll.surchargeEditor.percent')} 1`),
    ).toBeDisabled();
    expect(screen.queryByRole('button', { name: t('common:save') })).toBeNull();
  });
});
