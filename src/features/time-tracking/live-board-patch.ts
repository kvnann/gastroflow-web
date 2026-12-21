import type { LiveBoard, TimeStatusEvent } from '@kvnann/gastroflow-contracts';

export interface PatchedBoard {
  board: LiveBoard;
  /** The event cannot be applied exactly (unknown member, other day, clock-out); refetch the board. */
  refetch: boolean;
}

/**
 * Applies a `time.status` event to the cached board. Only working and paused are derived here;
 * a clock-out needs the shift times to tell `out` from `done`, so the caller refetches for it.
 */
export function patchLiveBoard(board: LiveBoard, event: TimeStatusEvent): PatchedBoard {
  if (event.date !== board.date) return { board, refetch: true };
  const changes = new Map(event.members.map((member) => [member.memberId, member]));
  let refetch = false;
  const known = new Set<string>();
  const members = board.members.map((member) => {
    const change = changes.get(member.memberId);
    if (!change) return member;
    known.add(member.memberId);
    if (change.state === 'out') refetch = true;
    const status =
      change.state === 'working' ? 'working' : change.state === 'paused' ? 'paused' : 'out';
    return { ...member, state: change.state, since: change.since, status } as const;
  });
  for (const id of changes.keys()) if (!known.has(id)) refetch = true;
  return { board: { ...board, members }, refetch };
}
