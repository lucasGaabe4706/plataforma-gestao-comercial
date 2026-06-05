import { io, type Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket || socket.disconnected) {
    const token = localStorage.getItem("token") ?? "";
    const base = (import.meta.env.VITE_API_URL as string | undefined ?? "").replace(/\/+$/, "");
    socket = io(base || window.location.origin, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });
  }
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}
