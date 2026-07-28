import { describe, expect, it } from "vitest";
import {
  ReconnectingStream,
  type SocketHandlers,
  type SocketHandle,
  type TimerApi,
} from "./stream";

/** A controllable fake socket + manual timer queue for deterministic tests. */
function harness() {
  const sockets: Array<{
    handlers: SocketHandlers;
    sent: string[];
    closed: boolean;
  }> = [];

  const connect = (handlers: SocketHandlers): SocketHandle => {
    const rec = { handlers, sent: [] as string[], closed: false };
    sockets.push(rec);
    return {
      send: (data: string) => rec.sent.push(data),
      close: () => {
        rec.closed = true;
      },
    };
  };

  const queue: Array<{ id: number; cb: () => void }> = [];
  let nextId = 1;
  const timers: TimerApi = {
    setTimeout: (cb) => {
      const id = nextId++;
      queue.push({ id, cb });
      return id;
    },
    clearTimeout: (h) => {
      const idx = queue.findIndex((q) => q.id === h);
      if (idx >= 0) queue.splice(idx, 1);
    },
  };

  const flush = (): void => {
    const pending = queue.splice(0, queue.length);
    for (const p of pending) p.cb();
  };

  return { sockets, connect, timers, flush };
}

describe("ReconnectingStream", () => {
  it("connects, resubscribes on open, and forwards messages", () => {
    const h = harness();
    const received: string[] = [];
    const stream = new ReconnectingStream({
      connect: h.connect,
      resubscribe: (send) => send("SUBSCRIBE"),
      onMessage: (d) => received.push(d),
      timers: h.timers,
      random: () => 0,
    });

    stream.start();
    expect(h.sockets).toHaveLength(1);
    h.sockets[0]!.handlers.onOpen();
    expect(h.sockets[0]!.sent).toContain("SUBSCRIBE");
    expect(stream.getState()).toBe("open");

    h.sockets[0]!.handlers.onMessage("tick");
    expect(received).toEqual(["tick"]);
  });

  it("reconnects after a disconnect and re-subscribes", () => {
    const h = harness();
    const stream = new ReconnectingStream({
      connect: h.connect,
      resubscribe: (send) => send("SUBSCRIBE"),
      onMessage: () => {},
      timers: h.timers,
      random: () => 0,
    });

    stream.start();
    h.sockets[0]!.handlers.onOpen();
    // Simulate an interruption.
    h.sockets[0]!.handlers.onClose();
    expect(stream.getState()).toBe("reconnecting");

    // Fire the scheduled reconnect timer.
    h.flush();
    expect(h.sockets).toHaveLength(2);
    h.sockets[1]!.handlers.onOpen();
    expect(stream.getState()).toBe("open");
    expect(h.sockets[1]!.sent).toContain("SUBSCRIBE");
  });

  it("resets the backoff attempt counter after a successful reconnect", () => {
    const h = harness();
    const stream = new ReconnectingStream({
      connect: h.connect,
      resubscribe: () => {},
      onMessage: () => {},
      timers: h.timers,
      random: () => 0,
    });
    stream.start();
    h.sockets[0]!.handlers.onOpen();
    h.sockets[0]!.handlers.onClose();
    expect(stream.getAttempt()).toBe(1);
    h.flush();
    h.sockets[1]!.handlers.onOpen();
    expect(stream.getAttempt()).toBe(0);
  });

  it("stop() closes the socket and halts reconnection", () => {
    const h = harness();
    const stream = new ReconnectingStream({
      connect: h.connect,
      resubscribe: () => {},
      onMessage: () => {},
      timers: h.timers,
      random: () => 0,
    });
    stream.start();
    h.sockets[0]!.handlers.onOpen();
    stream.stop();
    expect(h.sockets[0]!.closed).toBe(true);
    expect(stream.getState()).toBe("closed");

    // A late close must not schedule a reconnect.
    h.sockets[0]!.handlers.onClose();
    h.flush();
    expect(h.sockets).toHaveLength(1);
  });

  it("sends heartbeats while open", () => {
    const h = harness();
    const stream = new ReconnectingStream({
      connect: h.connect,
      resubscribe: () => {},
      onMessage: () => {},
      timers: h.timers,
      random: () => 0,
      heartbeatMs: 1000,
      heartbeatFrame: "PING",
    });
    stream.start();
    h.sockets[0]!.handlers.onOpen();
    // The first heartbeat is scheduled; fire it.
    h.flush();
    expect(h.sockets[0]!.sent.filter((s) => s === "PING").length).toBeGreaterThanOrEqual(1);
  });
});
