import { endpoints, type PlanView, type SchedulingSettings } from '@kvnann/gastroflow-contracts';
import { isoWeekStart, isoWeekday } from '@kvnann/gastroflow-domain';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, vi } from 'vitest';
import { AppRouter } from '@/router';
import {
  memberPermissions,
  okStoreGet,
  ownerPermissions,
  storeId,
  storePath,
  testId,
  testMembership,
  testStore,
  businessId,
  type PermissionsFor,
} from './fixtures';
import { endpointUrl, server } from './msw';
import { renderWithProviders } from './render';
import { okPlanView } from './shifts';
import { t } from './translate';

const cellWidth = 100;
const cellHeight = 50;

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  };
}

let positions: Map<string, { column: number; row: number }> | null = null;

function layoutOf(): Map<string, { column: number; row: number }> {
  if (positions) return positions;
  const keys = [...document.querySelectorAll<HTMLElement>('[data-cell-key]')].map(
    (cell) => cell.dataset.cellKey ?? '',
  );
  const members = [...new Set(keys.map((key) => key.split('|')[0]))];
  const weeks = [...new Set(keys.map((key) => isoWeekStart(key.split('|')[1] ?? '')))].sort();
  positions = new Map(
    keys.map((key) => {
      const [member = '', date = ''] = key.split('|');
      const week = weeks.indexOf(isoWeekStart(date));
      return [
        key,
        {
          column: isoWeekday(date) - 1,
          // One extra row per week for the day header.
          row: week * (members.length + 1) + 1 + members.indexOf(member),
        },
      ];
    }),
  );
  return positions;
}

/**
 * jsdom has no layout, so drag and drop would see every rectangle at the origin. This lays the
 * cells out on a grid (days across, people down, weeks stacked) and the chips inside their cells.
 */
export function installGridLayout(): void {
  positions = null;
  Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
    // The drag overlay is measured instead of the chip it copies, so it takes the chip's place.
    if (this instanceof HTMLElement && this.dataset.dragOverlay !== undefined) {
      const chip = document.querySelector(`[data-shift-id="${this.dataset.dragOverlay}"]`);
      if (chip) return chip.getBoundingClientRect();
    }
    const cell = this.closest('[data-cell-key]');
    const key = cell instanceof HTMLElement ? cell.dataset.cellKey : undefined;
    const position = key === undefined ? undefined : layoutOf().get(key);
    if (!position) return prototypeRect.call(this);
    const left = position.column * cellWidth;
    const top = position.row * cellHeight;
    return this.hasAttribute('data-shift-id')
      ? rect(left + 10, top + 10, cellWidth - 20, cellHeight - 20)
      : rect(left, top, cellWidth, cellHeight);
  };
}

// eslint-disable-next-line @typescript-eslint/unbound-method -- called with the element as `this` below
const prototypeRect = Element.prototype.getBoundingClientRect;
afterEach(() => {
  Element.prototype.getBoundingClientRect = prototypeRect;
  positions = null;
  vi.useRealTimers();
});

/** Moves a shift chip to another cell with the keyboard: Space, arrow keys, Space. */
export async function dragShift(user: UserEvent, shiftId: string, toKey: string): Promise<void> {
  const chip = document.querySelector<HTMLElement>(`[data-shift-id="${shiftId}"]`);
  const fromKey = chip?.closest<HTMLElement>('[data-cell-key]')?.dataset.cellKey;
  const layout = layoutOf();
  const from = fromKey === undefined ? undefined : layout.get(fromKey);
  const to = layout.get(toKey);
  if (!chip || !from || !to) throw new Error(`Cannot drag ${shiftId} to ${toKey}`);
  act(() => {
    chip.focus();
  });
  await user.keyboard(' ');
  // dnd-kit measures the drop targets shortly after the drag starts.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 120));
  });
  const keys: string[] = [];
  for (let i = 0; i < Math.abs(to.column - from.column); i++)
    keys.push(to.column > from.column ? '{ArrowRight}' : '{ArrowLeft}');
  for (let i = 0; i < Math.abs(to.row - from.row); i++)
    keys.push(to.row > from.row ? '{ArrowDown}' : '{ArrowUp}');
  for (const key of keys) {
    await user.keyboard(key);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  await user.keyboard(' ');
}

export function chipIn(cellKey: string, shiftId?: string): HTMLElement | null {
  const cell = document.querySelector(`[data-cell-key="${cellKey}"]`);
  return (
    cell?.querySelector<HTMLElement>(
      shiftId ? `[data-shift-id="${shiftId}"]` : '[data-shift-id]',
    ) ?? null
  );
}

export const defaultSettings: SchedulingSettings = {
  storeId,
  openingHours: [],
  minShiftMinutes: 240,
  maxShiftMinutes: 720,
  restMinutes: 660,
  claimMode: 'approval',
  version: 1,
};

export interface RenderPlanOptions {
  /** Plan view the server returns (or a function evaluated per request). */
  view: PlanView | (() => PlanView);
  /** Member role of the signed-in user; omitted: owner. */
  role?: 'manager' | 'worker';
  permissions?: PermissionsFor;
  search?: string;
  /** Which plan view to show; the page opens the calendar, the roster tests switch to the grid. */
  planView?: 'calendar' | 'roster';
}

/** Clicks the roster toggle as soon as the page offers it; a member without edit rights has none. */
function showRoster(): void {
  void waitFor(() => screen.getByRole('button', { name: t('app:shiftPlan.calendar.roster') }))
    .then((button) => {
      act(() => {
        button.click();
      });
    })
    .catch(() => undefined);
}

/** Renders the plan page of the default store with every endpoint it reads answered. */
export function renderPlan(options: RenderPlanOptions) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    okPlanView(options.view),
    http.get(endpointUrl(endpoints.schedulingSettings.get), () =>
      HttpResponse.json(defaultSettings),
    ),
    http.get(endpointUrl(endpoints.staffingRequirements.list), () => HttpResponse.json([])),
    http.get(endpointUrl(endpoints.staffingExceptions.list), () => HttpResponse.json([])),
  );
  const rendered = renderWithProviders(<AppRouter />, {
    route: storePath(`shifts${options.search ?? ''}`),
    session: 'authenticated',
    ...(options.role
      ? {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: options.role }],
            }),
          ],
          permissions:
            options.permissions ??
            memberPermissions(options.role, options.role === 'manager' ? { shifts: 'edit' } : {}),
        }
      : { permissions: options.permissions ?? ownerPermissions }),
  });
  if ((options.planView ?? 'roster') === 'roster' && options.role !== 'worker') showRoster();
  return { ...rendered, user: userEvent.setup() };
}

export { screen, testId };
