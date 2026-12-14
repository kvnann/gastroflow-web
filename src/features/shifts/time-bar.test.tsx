import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { t } from '@/test/translate';
import { TimeBar } from './time-bar';

function renderBar(
  date: string,
  startTime: string,
  endTime: string,
  onChange: (next: { startTime: string; endTime: string }) => void = () => undefined,
) {
  return render(
    <TimeBar
      date={date}
      timeZone="Europe/Berlin"
      startTime={startTime}
      endTime={endTime}
      onChange={onChange}
    />,
  );
}

const ticks = (container: HTMLElement) => container.querySelectorAll('[data-tick="day"]').length;

describe('TimeBar', () => {
  test('a normal day spans 24 hours', () => {
    const { container } = renderBar('2026-12-15', '09:00', '17:00');
    expect(ticks(container)).toBe(24);
  });

  test('time bar of 2026-10-25 spans 25 hours', () => {
    const { container } = renderBar('2026-10-25', '09:00', '17:00');
    expect(ticks(container)).toBe(25);
    expect(screen.getByRole('group')).toHaveAttribute('data-day-minutes', '1500');
    expect(screen.getByText('25 h')).toBeVisible();
  });

  test('the spring-forward day spans 23 hours', () => {
    const { container } = renderBar('2026-03-29', '09:00', '17:00');
    expect(ticks(container)).toBe(23);
  });

  test('handles move in 15-minute steps and report wall-clock times', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderBar('2026-12-15', '09:00', '17:00', onChange);
    screen.getByRole('slider', { name: t('shifts:editor.start') }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith({ startTime: '09:15', endTime: '17:00' });
    screen.getByRole('slider', { name: t('shifts:editor.end') }).focus();
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith({ startTime: '09:00', endTime: '16:45' });
  });

  test('steps are elapsed time on the fall-back day', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderBar('2026-10-25', '03:00', '11:00', onChange);
    const start = screen.getByRole('slider', { name: t('shifts:editor.start') });
    // 03:00 is the fourth hour of this 25-hour day.
    expect(start).toHaveAttribute('aria-valuenow', '240');
    start.focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith({ startTime: '03:15', endTime: '11:00' });
  });

  test('the end handle may pass midnight', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderBar('2026-12-15', '18:00', '23:45', onChange);
    screen.getByRole('slider', { name: t('shifts:editor.end') }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith({ startTime: '18:00', endTime: '00:00' });
  });

  test('the end handle stops one step short of 24 hours after the start', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderBar('2026-12-15', '06:00', '05:45', onChange);
    screen.getByRole('slider', { name: t('shifts:editor.end') }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenLastCalledWith({ startTime: '06:00', endTime: '05:45' });
  });

  test('the handles cannot cross each other', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderBar('2026-12-15', '09:00', '09:15', onChange);
    screen.getByRole('slider', { name: t('shifts:editor.end') }).focus();
    await user.keyboard('{ArrowLeft}');
    expect(onChange).toHaveBeenLastCalledWith({ startTime: '09:00', endTime: '09:15' });
  });

  test('a disabled bar ignores the keyboard', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <TimeBar
        date="2026-12-15"
        timeZone="Europe/Berlin"
        startTime="09:00"
        endTime="17:00"
        disabled
        onChange={onChange}
      />,
    );
    screen.getByRole('slider', { name: t('shifts:editor.start') }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).not.toHaveBeenCalled();
  });
});
