import { afterEach, describe, expect, test, vi } from 'vitest';
import { openSessionBroadcast, type SessionMessage } from './session-broadcast';

const channels: { close: () => void }[] = [];

function track<T extends { close: () => void }>(channel: T): T {
  channels.push(channel);
  return channel;
}

afterEach(() => {
  for (const channel of channels.splice(0)) channel.close();
  vi.unstubAllGlobals();
});

async function nextMessage(receive: ReturnType<typeof vi.fn>): Promise<void> {
  await vi.waitFor(() => {
    expect(receive).toHaveBeenCalled();
  });
}

describe('openSessionBroadcast with BroadcastChannel', () => {
  test('delivers messages to other listeners, not to the sender', async () => {
    const sent = vi.fn();
    const received = vi.fn();
    const sender = track(openSessionBroadcast(sent));
    track(openSessionBroadcast(received));
    sender.post({ type: 'signedIn', userId: 'user-1' });
    await nextMessage(received);
    expect(received).toHaveBeenCalledWith({ type: 'signedIn', userId: 'user-1' });
    expect(sent).not.toHaveBeenCalled();
  });

  test('ignores malformed messages', async () => {
    const received = vi.fn();
    track(openSessionBroadcast(received));
    const raw = track(new BroadcastChannel('gf.session'));
    raw.postMessage({ type: 'signedIn' });
    raw.postMessage('signedOut');
    raw.postMessage({ type: 'signedOut' });
    await nextMessage(received);
    expect(received.mock.calls).toEqual([[{ type: 'signedOut' }]]);
  });
});

describe('openSessionBroadcast without BroadcastChannel', () => {
  test('falls back to storage events and leaves nothing in storage', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const received = vi.fn();
    const channel = track(openSessionBroadcast(received));

    const message: SessionMessage = { type: 'signedOut' };
    channel.post(message);
    expect(setItem).toHaveBeenCalledWith('gf.session.event', JSON.stringify(message));
    expect(localStorage.getItem('gf.session.event')).toBeNull();

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'gf.session.event',
        newValue: JSON.stringify({ type: 'signedIn', userId: 'user-2' }),
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: 'gf.session.event', newValue: null }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'gf.session.event', newValue: '{' }));
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'other', newValue: JSON.stringify(message) }),
    );
    expect(received.mock.calls).toEqual([[{ type: 'signedIn', userId: 'user-2' }]]);

    channel.close();
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'gf.session.event', newValue: JSON.stringify(message) }),
    );
    expect(received).toHaveBeenCalledOnce();
    setItem.mockRestore();
  });
});
