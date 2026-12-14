import type { io, ManagerOptions, Socket, SocketOptions } from 'socket.io-client';

type Listener = (...args: unknown[]) => void;
type AuthCallback = (data: object) => void;
type Options = Partial<ManagerOptions & SocketOptions>;

/** The part of a Socket.IO client socket the app uses, driven by the test instead of a network. */
export class FakeSocket {
  connected = false;
  active = true;
  readonly handshakes: object[] = [];
  readonly emits: { event: string; args: unknown[] }[] = [];
  private readonly listeners = new Map<string, Set<Listener>>();
  /** While set, every handshake is refused with UNAUTHENTICATED. */
  refusing = false;
  private closed = false;

  constructor(
    readonly url: string,
    readonly options: Options,
  ) {
    this.connect();
  }

  connect(): this {
    const auth = this.options.auth;
    if (typeof auth !== 'function') throw new Error('auth must be a callback');
    (auth as (cb: AuthCallback) => void)((data) => {
      if (this.closed) return;
      this.handshakes.push(data);
      if (this.refusing) {
        this.connected = false;
        this.active = false;
        this.trigger('connect_error', new Error('UNAUTHENTICATED'));
        return;
      }
      this.connected = true;
      this.trigger('connect');
    });
    return this;
  }

  on(event: string, listener: Listener): this {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(event, set);
    return this;
  }

  off(event: string, listener: Listener): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  removeAllListeners(): this {
    this.listeners.clear();
    return this;
  }

  emit(event: string, ...args: unknown[]): this {
    this.emits.push({ event, args });
    return this;
  }

  disconnect(): this {
    this.closed = true;
    this.connected = false;
    return this;
  }

  /** Delivers a server event to the app's listeners. */
  receive(event: string, payload: unknown): void {
    this.trigger(event, payload);
  }

  /** The transport dropped; Socket.IO would reconnect on its own. */
  dropConnection(): void {
    this.connected = false;
    this.active = true;
    this.trigger('disconnect', 'transport close');
    this.connect();
  }

  /** The server ended the connection (token expiry); the client has to connect again itself. */
  serverDisconnect(): void {
    this.connected = false;
    this.active = false;
    this.trigger('disconnect', 'io server disconnect');
  }

  /** The handshake was rejected. */
  rejectHandshake(): void {
    this.connected = false;
    this.active = false;
    this.trigger('connect_error', new Error('UNAUTHENTICATED'));
  }

  emitted(event: string): unknown[] {
    return this.emits.filter((entry) => entry.event === event).map((entry) => entry.args[0]);
  }

  get lastHandshake(): { auth: object } {
    const auth = this.handshakes.at(-1);
    if (!auth) throw new Error('no handshake yet');
    return { auth };
  }

  private trigger(event: string, ...args: unknown[]): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
  }
}

/** Every socket created through the fake `io`, oldest first; cleared by `resetFakeIo`. */
export const fakeSockets: FakeSocket[] = [];

export function resetFakeIo(): void {
  fakeSockets.length = 0;
}

/** Drop-in for `io` from socket.io-client. */
export const fakeIo = ((url: string, options: Options) => {
  const socket = new FakeSocket(url, options);
  fakeSockets.push(socket);
  return socket as unknown as Socket;
}) as unknown as typeof io;

export function lastSocket(): FakeSocket {
  const socket = fakeSockets.at(-1);
  if (!socket) throw new Error('no socket was created');
  return socket;
}
