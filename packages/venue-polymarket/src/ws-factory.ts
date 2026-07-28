import WebSocket from "ws";
import type { SocketFactory } from "@app/venue-core";

/**
 * Build a {@link SocketFactory} backed by the `ws` package. Injected into the
 * adapter so tests can substitute a fake socket and never open a real
 * connection.
 */
export function createWsSocketFactory(url: string): SocketFactory {
  return (handlers) => {
    const socket = new WebSocket(url);
    socket.on("open", () => handlers.onOpen());
    socket.on("message", (data: WebSocket.RawData) => handlers.onMessage(data.toString()));
    socket.on("close", () => handlers.onClose());
    socket.on("error", (err: Error) => handlers.onError(err));
    return {
      send: (data: string) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(data);
      },
      close: () => socket.close(),
    };
  };
}
