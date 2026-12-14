import { realtimeEvents } from '@kvnann/gastroflow-contracts';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { businessId, otherBusinessId, otherStoreId, storeId } from '@/test/fixtures';
import { fakeIo, lastSocket } from '@/test/fake-io';
import { createRealtime, type RealtimeOptions } from './realtime';

const ctx = { businessId, storeId };

function tokens(list: string[]): () => Promise<string | null> {
  let index = 0;
  return () => Promise.resolve(list[Math.min(index++, list.length - 1)] ?? null);
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function connect(getToken: RealtimeOptions['getToken'] = tokens(['t1', 't2', 't3'])) {
  const rt = createRealtime({ url: 'http://api.test', getToken, connect: fakeIo });
  return { rt, socket: lastSocket() };
}

describe('createRealtime', () => {
  test('uses websocket only on the contract path', async () => {
    const { socket } = connect();
    await settle();
    expect(socket.url).toBe('http://api.test');
    expect(socket.options).toMatchObject({ path: '/v1/socket', transports: ['websocket'] });
    expect(socket.lastHandshake.auth).toEqual({ token: 't1' });
  });

  test('reconnect sends the refreshed token and re-subscribes the store', async () => {
    const { rt, socket } = connect();
    rt.subscribeStore(ctx);
    await settle();
    socket.dropConnection();
    await settle();
    expect(socket.lastHandshake.auth).toEqual({ token: 't2' });
    expect(socket.emitted(realtimeEvents.subscribeStore)).toEqual([ctx, ctx]);
  });

  test('a server disconnect at token expiry connects again with a new token', async () => {
    const { socket } = connect();
    await settle();
    socket.serverDisconnect();
    await settle();
    expect(socket.connected).toBe(true);
    expect(socket.lastHandshake.auth).toEqual({ token: 't2' });
  });

  test('a rejected handshake is retried with backoff and a new token', async () => {
    const { socket } = connect();
    await settle();
    socket.rejectHandshake();
    await vi.advanceTimersByTimeAsync(999);
    expect(socket.connected).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(socket.connected).toBe(true);
    expect(socket.lastHandshake.auth).toEqual({ token: 't2' });
  });

  test('a refused handshake and a server disconnect force a renewed token', async () => {
    const forced: boolean[] = [];
    const { socket } = connect(({ force }) => {
      forced.push(force);
      return Promise.resolve('t');
    });
    await settle();
    socket.rejectHandshake();
    await vi.advanceTimersByTimeAsync(1_000);
    socket.serverDisconnect();
    await settle();
    expect(forced).toEqual([false, true, true]);
  });

  test('retries stop after three refused handshakes in a row', async () => {
    const { socket } = connect();
    await settle();
    socket.refusing = true;
    socket.rejectHandshake();
    await vi.advanceTimersByTimeAsync(300_000);
    // The first refusal (rejectHandshake) counts, then two more handshakes are refused.
    expect(socket.handshakes).toHaveLength(3);
    expect(socket.connected).toBe(false);
  });

  test('a session that cannot be renewed ends the retries', async () => {
    const answers: (string | null)[] = ['t1', null];
    const { socket } = connect(() => Promise.resolve(answers.shift() ?? null));
    await settle();
    socket.rejectHandshake();
    await vi.advanceTimersByTimeAsync(1_000);
    socket.rejectHandshake();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(socket.handshakes).toHaveLength(2);
    expect(socket.connected).toBe(false);
  });

  test('without a token the handshake carries an empty one instead of hanging', async () => {
    const { socket } = connect(() => Promise.resolve(null));
    await settle();
    expect(socket.lastHandshake.auth).toEqual({ token: '' });
  });

  test('switching store leaves the old one and joins the new one', async () => {
    const { rt, socket } = connect();
    await settle();
    const leaveFirst = rt.subscribeStore(ctx);
    const next = { businessId: otherBusinessId, storeId: otherStoreId };
    rt.subscribeStore(next);
    leaveFirst();
    expect(socket.emitted(realtimeEvents.unsubscribeStore)).toEqual([ctx]);
    expect(socket.emitted(realtimeEvents.subscribeStore)).toEqual([ctx, next]);
  });

  test('the cleanup of the current store unsubscribes it and a reconnect does not rejoin', async () => {
    const { rt, socket } = connect();
    await settle();
    rt.subscribeStore(ctx)();
    socket.dropConnection();
    await settle();
    expect(socket.emitted(realtimeEvents.unsubscribeStore)).toEqual([ctx]);
    expect(socket.emitted(realtimeEvents.subscribeStore)).toEqual([ctx]);
  });

  test('delivers valid events and ignores malformed ones', async () => {
    const { rt, socket } = connect();
    await settle();
    const handler = vi.fn();
    const off = rt.on(realtimeEvents.shiftsChanged, handler);
    socket.receive(realtimeEvents.shiftsChanged, { businessId, storeId, dates: ['2026-12-14'] });
    socket.receive(realtimeEvents.shiftsChanged, { businessId, storeId, dates: 'x' });
    socket.receive(realtimeEvents.shiftsChanged, null);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ businessId, storeId, dates: ['2026-12-14'] });
    off();
    socket.receive(realtimeEvents.shiftsChanged, { businessId, storeId, dates: [] });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('onReconnect fires after every connection except the first', async () => {
    const { rt, socket } = connect();
    const handler = vi.fn();
    rt.onReconnect(handler);
    await settle();
    expect(handler).not.toHaveBeenCalled();
    socket.dropConnection();
    await settle();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('close stops reconnecting', async () => {
    const { rt, socket } = connect();
    await settle();
    socket.rejectHandshake();
    rt.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(socket.connected).toBe(false);
  });
});
