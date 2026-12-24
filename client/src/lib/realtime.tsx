import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import type { AssignmentDTO, ServerEvents, TrackingPointDTO } from '@milbaant/shared';
import { useMe } from '@/features/session';
import { socketUrl } from './api';

type Status = 'off' | 'connecting' | 'live' | 'reconnecting';
const RealtimeContext = createContext<Status>('off');
export const useRealtimeStatus = () => use(RealtimeContext);

/**
 * Keeps open screens up to date. The server only says what changed; the screen then
 * loads it through the normal API, so everyone keeps seeing only what they may see.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [connection, setConnection] = useState<Exclude<Status, 'off'>>('connecting');
  const userId = me?.id;

  useEffect(() => {
    if (!userId) return;
    const socket: Socket<ServerEvents> = io(socketUrl, { withCredentials: true });
    const refresh = (...keys: string[]) => {
      for (const key of keys) void client.invalidateQueries({ queryKey: [key] });
    };
    let wasConnected = false;
    socket.on('connect', () => {
      setConnection('live');
      // Catch up on anything that happened while the connection was down.
      if (wasConnected) refresh('donations', 'donation', 'requests', 'request', 'assignments', 'assignment', 'dashboard', 'notifications');
      wasConnected = true;
    });
    let retry: ReturnType<typeof setTimeout> | undefined;
    socket.on('disconnect', (reason) => {
      setConnection('reconnecting');
      if (reason !== 'io server disconnect') return;
      // The server ended the connection: after a new password, a new role or a suspension.
      refresh('me');
      retry = setTimeout(() => socket.connect(), 800);
    });
    socket.on('connect_error', () => {
      setConnection('reconnecting');
      // Not active means the server refused the session, so check whether we are still signed in.
      if (!socket.active) refresh('me');
    });

    socket.on('notification:new', (n) => {
      refresh('notifications');
      toast(n.title, {
        description: n.body,
        ...(n.link ? { action: { label: 'Open', onClick: () => void navigate(n.link!) } } : {}),
      });
    });
    socket.on('donation:changed', () => refresh('donations', 'donation', 'dashboard', 'matching', 'admin', 'impact'));
    socket.on('request:changed', () => refresh('requests', 'request', 'dashboard', 'matching', 'admin'));
    socket.on('assignment:changed', () => refresh('assignments', 'assignment', 'donation', 'dashboard', 'volunteers', 'admin'));
    socket.on('verification:changed', () => refresh('me', 'dashboard', 'donations', 'requests'));
    socket.on('tracking:location', ({ assignmentId, point }) => {
      const move = (a: AssignmentDTO): AssignmentDTO => (a.id === assignmentId ? { ...a, lastLocation: point, locationSharing: true } : a);
      client.setQueryData<AssignmentDTO>(['assignment', assignmentId], (old) => (old ? move(old) : old));
      client.setQueriesData<{ items: AssignmentDTO[] }>({ queryKey: ['assignments'] }, (old) => (old?.items ? { ...old, items: old.items.map(move) } : old));
      client.setQueryData<TrackingPointDTO[]>(['path', assignmentId], (old) => (old ? [...old, point] : old));
    });
    return () => {
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
      setConnection('connecting');
    };
  }, [userId, client, navigate]);

  return <RealtimeContext value={userId ? connection : 'off'}>{children}</RealtimeContext>;
}
