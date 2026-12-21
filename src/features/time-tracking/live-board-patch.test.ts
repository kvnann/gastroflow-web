import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { lena, paul, testLiveBoard, testLiveMember } from '@/test/time-tracking';
import { patchLiveBoard } from './live-board-patch';

const board = testLiveBoard([
  testLiveMember({ memberId: lena }),
  testLiveMember({ memberId: paul, firstName: 'Paul', state: 'working', status: 'working' }),
]);
const event = (members: { memberId: string; state: 'out' | 'working' | 'paused' }[]) => ({
  businessId: testId(1),
  storeId: testId(11),
  date: '2026-12-15',
  members: members.map((member) => ({ ...member, since: '2026-12-15T08:02:00.000Z' })),
});

describe('patchLiveBoard', () => {
  test('moves Lena from not arrived to working with since', () => {
    const result = patchLiveBoard(board, event([{ memberId: lena, state: 'working' }]));
    expect(result.refetch).toBe(false);
    expect(result.board.members[0]).toMatchObject({
      status: 'working',
      state: 'working',
      since: '2026-12-15T08:02:00.000Z',
    });
    expect(result.board.members[1]).toBe(board.members[1]);
  });

  test('a pause is shown as paused', () => {
    const result = patchLiveBoard(board, event([{ memberId: paul, state: 'paused' }]));
    expect(result.board.members[1]?.status).toBe('paused');
  });

  test('an unknown member sets the refetch flag', () => {
    expect(
      patchLiveBoard(board, event([{ memberId: testId(499), state: 'working' }])).refetch,
    ).toBe(true);
  });

  test('a clock-out is applied and flagged for refetch because out and done need the shift', () => {
    const result = patchLiveBoard(board, event([{ memberId: paul, state: 'out' }]));
    expect(result.board.members[1]?.status).toBe('out');
    expect(result.refetch).toBe(true);
  });

  test('an event for another day leaves the board alone', () => {
    const result = patchLiveBoard(board, {
      ...event([{ memberId: lena, state: 'working' }]),
      date: '2026-12-16',
    });
    expect(result).toEqual({ board, refetch: true });
  });
});
