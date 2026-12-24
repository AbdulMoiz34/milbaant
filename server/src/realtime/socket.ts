import type { Server as HttpServer } from 'node:http';
import { parseCookie } from 'cookie';
import { Server } from 'socket.io';
import type { Role, ServerEvents } from '@milbaant/shared';
import { isAllowedOrigin } from '../config/env';
import { COOKIE_NAME, resolveSession } from '../services/session';
import { logger } from '../utils/logger';

type Io = Server<Record<string, never>, ServerEvents, Record<string, never>, { userId: string; role: Role }>;
let io: Io | null = null;

export const rooms = {
  user: (id: unknown) => `user:${String(id)}`,
  ngo: (id: unknown) => `ngo:${String(id)}`,
  role: (role: Role) => `role:${role}`,
};

/** Each connection joins rooms chosen by the server from the signed-in account, never by the browser. */
export function startRealtime(server: HttpServer): Io {
  io = new Server(server, {
    cors: { origin: (origin, done) => done(null, !origin || isAllowedOrigin(origin)), credentials: true },
    serveClient: false,
  });
  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      const host = socket.handshake.headers.host;
      if (origin && !isAllowedOrigin(origin) && new URL(origin).host !== host) return next(new Error('unauthorized'));
      const token = parseCookie(socket.handshake.headers.cookie ?? '')[COOKIE_NAME];
      const session = token ? await resolveSession(token) : null;
      if (!session) return next(new Error('unauthorized'));
      socket.data.userId = String(session.user._id);
      socket.data.role = session.user.role;
      await socket.join([rooms.user(session.user._id), rooms.role(session.user.role)]);
      if (session.ngo) await socket.join(rooms.ngo(session.ngo._id));
      next();
    } catch (error) {
      logger.warn({ error }, 'Socket sign-in failed');
      next(new Error('unauthorized'));
    }
  });
  return io;
}

export function emit<E extends keyof ServerEvents>(to: string[], event: E, ...args: Parameters<ServerEvents[E]>): void {
  if (!io || to.length === 0) return;
  // socket.io delivers once per socket even when it is in several of these rooms.
  (io.to([...new Set(to)]) as unknown as { emit: (e: string, ...a: unknown[]) => void }).emit(event, ...args);
}

/** Ends live connections after suspension, sign-out or a role change. */
export function disconnectUser(userId: unknown): void {
  io?.in(rooms.user(userId)).disconnectSockets(true);
}

export async function stopRealtime(): Promise<void> {
  await io?.close();
  io = null;
}
