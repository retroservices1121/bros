/**
 * Generic reconnecting stream manager (README 32): exponential backoff with
 * jitter, heartbeats, and automatic re-subscription after reconnect. Transport
 * agnostic — the socket factory and timers are injected so the reconnection
 * logic is fully unit-testable with a fake socket.
 */

export interface SocketHandlers {
  onOpen(): void;
  onMessage(data: string): void;
  onClose(): void;
  onError(error: unknown): void;
}

export interface SocketHandle {
  send(data: string): void;
  close(): void;
}

export type SocketFactory = (handlers: SocketHandlers) => SocketHandle;

export interface TimerApi {
  setTimeout(cb: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const defaultTimers: TimerApi = {
  setTimeout: (cb, ms) => setTimeout(cb, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export interface BackoffConfig {
  baseMs: number;
  maxMs: number;
  factor: number;
}

export interface ReconnectingStreamOptions {
  connect: SocketFactory;
  /** Called on every (re)connect to (re)send subscription frames. */
  resubscribe: (send: (data: string) => void) => void;
  /** Called for each inbound message. */
  onMessage: (data: string) => void;
  onError?: (error: unknown) => void;
  onStateChange?: (state: StreamState) => void;
  backoff?: Partial<BackoffConfig>;
  /** If set, send a heartbeat frame at this interval while connected. */
  heartbeatMs?: number;
  heartbeatFrame?: string;
  timers?: TimerApi;
  /** Jitter source in [0,1). Injectable for deterministic tests. */
  random?: () => number;
}

export type StreamState = "idle" | "connecting" | "open" | "reconnecting" | "closed";

const DEFAULT_BACKOFF: BackoffConfig = { baseMs: 500, maxMs: 30_000, factor: 2 };

export class ReconnectingStream {
  private readonly opts: ReconnectingStreamOptions;
  private readonly timers: TimerApi;
  private readonly backoff: BackoffConfig;
  private readonly random: () => number;

  private socket: SocketHandle | undefined;
  private running = false;
  private attempt = 0;
  private reconnectTimer: unknown;
  private heartbeatTimer: unknown;
  private state: StreamState = "idle";

  constructor(opts: ReconnectingStreamOptions) {
    this.opts = opts;
    this.timers = opts.timers ?? defaultTimers;
    this.backoff = { ...DEFAULT_BACKOFF, ...opts.backoff };
    this.random = opts.random ?? Math.random;
  }

  getState(): StreamState {
    return this.state;
  }

  getAttempt(): number {
    return this.attempt;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.open();
  }

  stop(): void {
    this.running = false;
    this.clearReconnect();
    this.clearHeartbeat();
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        /* ignore */
      }
      this.socket = undefined;
    }
    this.setState("closed");
  }

  private open(): void {
    if (!this.running) return;
    this.setState(this.attempt === 0 ? "connecting" : "reconnecting");
    this.socket = this.opts.connect({
      onOpen: () => this.handleOpen(),
      onMessage: (data) => this.opts.onMessage(data),
      onClose: () => this.handleDisconnect(),
      onError: (err) => {
        this.opts.onError?.(err);
        this.handleDisconnect();
      },
    });
  }

  private handleOpen(): void {
    if (!this.running) return;
    this.attempt = 0;
    this.setState("open");
    const send = (data: string): void => this.socket?.send(data);
    this.opts.resubscribe(send);
    this.startHeartbeat();
  }

  private handleDisconnect(): void {
    this.clearHeartbeat();
    if (!this.running) return;
    // Avoid double-scheduling if both onError and onClose fire.
    if (this.reconnectTimer !== undefined) return;
    this.socket = undefined;
    const delay = this.nextDelay();
    this.attempt += 1;
    this.setState("reconnecting");
    this.reconnectTimer = this.timers.setTimeout(() => {
      this.reconnectTimer = undefined;
      this.open();
    }, delay);
  }

  /** Exponential backoff with full jitter. */
  private nextDelay(): number {
    const exp = Math.min(
      this.backoff.maxMs,
      this.backoff.baseMs * Math.pow(this.backoff.factor, this.attempt),
    );
    return Math.floor(exp * this.random());
  }

  private startHeartbeat(): void {
    if (!this.opts.heartbeatMs) return;
    this.clearHeartbeat();
    const tick = (): void => {
      if (!this.running || this.state !== "open") return;
      this.socket?.send(this.opts.heartbeatFrame ?? "ping");
      this.heartbeatTimer = this.timers.setTimeout(tick, this.opts.heartbeatMs!);
    };
    this.heartbeatTimer = this.timers.setTimeout(tick, this.opts.heartbeatMs);
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer !== undefined) {
      this.timers.clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== undefined) {
      this.timers.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
  }

  private setState(state: StreamState): void {
    if (this.state === state) return;
    this.state = state;
    this.opts.onStateChange?.(state);
  }
}
