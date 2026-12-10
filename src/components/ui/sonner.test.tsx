import { toCssVariables } from '@kvnann/gastroflow-ui-tokens';
import { act, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { describe, expect, test } from 'vitest';
import { i18n } from '@/lib/i18n';
import { t } from '@/test/translate';
import { Toaster } from './sonner';

const defined = new Set([...toCssVariables().matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

async function renderToaster(): Promise<HTMLElement> {
  render(<Toaster />);
  act(() => {
    toast('Gespeichert');
  });
  return waitFor(() => {
    const toaster = document.querySelector<HTMLElement>('[data-sonner-toaster]');
    if (!toaster) throw new Error('toaster not rendered');
    return toaster;
  });
}

describe('Toaster', () => {
  test('styles toasts only with variables the token stylesheet defines', async () => {
    const toaster = await renderToaster();
    const style = toaster.getAttribute('style') ?? '';
    const used = [...style.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !defined.has(name))).toEqual([]);
  });

  test('labels the notification region in the UI language', async () => {
    await i18n.changeLanguage('en');
    await renderToaster();
    expect(screen.getByRole('region', { name: t('app:notifications') })).toBeInTheDocument();
  });
});
