import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { TRACKABLE_ASSIGNMENT_STATUSES, type AssignmentDTO, type AssignmentStatus, type ComplaintType, type FailureReason, type ImageDTO, type Page, type TrackingPointDTO } from '@milbaant/shared';
import { ApiError, api } from '@/lib/api';
import { useAction } from '@/lib/query';

export const useAssignments = (filters: Record<string, string | number | undefined>, enabled = true) =>
  useQuery({ queryKey: ['assignments', filters], queryFn: () => api.get<Page<AssignmentDTO>>('/assignments', filters), placeholderData: keepPreviousData, enabled });
export const useAssignment = (id: string | undefined) =>
  useQuery({ queryKey: ['assignment', id], queryFn: () => api.get<AssignmentDTO>(`/assignments/${id}`), enabled: Boolean(id) });
export const useDeliveryPath = (id: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: ['path', id], queryFn: () => api.get<TrackingPointDTO[]>(`/delivery/${id}/path`), enabled: Boolean(id) && enabled });

const STEP_DONE: Partial<Record<AssignmentStatus, string>> = {
  accepted: 'Delivery accepted. The addresses are open now.',
  declined: 'Delivery declined',
  en_route_pickup: 'Trip started. The donor has been told.',
  picked_up: 'Pickup confirmed',
  en_route_delivery: 'The household knows you are coming',
  delivered: 'Delivered. Thank you!',
  failed: 'Problem reported to the NGO',
  cancelled: 'Assignment cancelled',
};
export interface StatusUpdate {
  status: AssignmentStatus;
  note?: string;
  failureReason?: FailureReason;
}
export function useAssignmentActions(id: string) {
  return {
    setStatus: useAction(
      async (v: StatusUpdate) => {
        await api.patch(`/assignments/${id}/status`, v);
        return v.status;
      },
      { success: (s) => STEP_DONE[s] ?? 'Updated' },
    ),
    /** Uploads the photos first, then moves the delivery on. */
    prove: useAction(
      async (v: { step: 'picked_up' | 'delivered'; files: File[]; note?: string }) => {
        if (v.files.length) await api.upload<ImageDTO[]>(`/delivery/${id}/${v.step === 'picked_up' ? 'pickup' : 'delivery'}-proof`, v.files);
        await api.patch(`/assignments/${id}/status`, { status: v.step, ...(v.note ? { note: v.note } : {}) });
        return v.step;
      },
      { success: (s) => STEP_DONE[s] ?? 'Updated', quiet: true },
    ),
    addNote: useAction((note: string) => api.post(`/assignments/${id}/notes`, { note }), { success: 'Note added' }),
    setConsent: useAction((consent: boolean) => api.post(`/delivery/${id}/location-consent`, { consent }), { invalidate: ['assignment', 'assignments'], quiet: true }),
  };
}

export const useAllocate = () => useAction((v: { donationId: string; requestId: string; amount: number }) => api.post<{ id: string }>('/allocations', v), { success: 'Matched with the household', quiet: true });
export const useReleaseAllocation = () => useAction((v: { id: string; reason: string }) => api.post(`/allocations/${v.id}/release`, { reason: v.reason }), { success: 'Match released', quiet: true });
export const useAssign = () => useAction((v: { allocationId: string; volunteerId: string; note?: string }) => api.post<AssignmentDTO>('/assignments', v), { success: 'The volunteer has been asked', quiet: true });
export const useConfirmDelivery = () =>
  useAction((v: { assignmentId: string; allGood: boolean; issueType?: ComplaintType; note?: string }) => api.post(`/delivery/${v.assignmentId}/confirm`, { allGood: v.allGood, ...(v.issueType ? { issueType: v.issueType } : {}), ...(v.note ? { note: v.note } : {}) }), {
    success: 'Thank you, that is confirmed',
    quiet: true,
  });

/* ------------------------------------------------------------------ Sharing a location, only while travelling */

export type SharingState =
  | { kind: 'off' }
  | { kind: 'starting' }
  | { kind: 'on'; lastSent: number | null; position: { lat: number; lng: number; at: string } }
  | { kind: 'error'; message: string };

const SEND_EVERY_MS = 10_000;
const STARTING: SharingState = { kind: 'starting' };

/**
 * Sends the volunteer's real position while a delivery is active and sharing is switched on.
 * It never starts by itself: the volunteer turns it on, and the browser asks for permission.
 */
export function useLocationSharing(task: AssignmentDTO) {
  const [state, setState] = useState<SharingState>(STARTING);
  const { id, locationSharing: consented } = task;
  const trackable = TRACKABLE_ASSIGNMENT_STATUSES.includes(task.status);
  const active = consented && trackable;
  const supported = 'geolocation' in navigator;

  useEffect(() => {
    if (!active || !supported) return;
    let lastSent = 0;
    const send = async (p: GeolocationPosition, position: { lat: number; lng: number; at: string }) => {
      try {
        await api.post(`/delivery/${id}/location`, {
          lat: position.lat,
          lng: position.lng,
          accuracy: p.coords.accuracy,
          heading: Number.isFinite(p.coords.heading) ? p.coords.heading : null,
          speed: Number.isFinite(p.coords.speed) ? p.coords.speed : null,
          recordedAt: position.at,
        });
        setState({ kind: 'on', lastSent: Date.now(), position });
      } catch (e) {
        // The delivery ended, or sharing was switched off on another device.
        if (e instanceof ApiError && (e.status === 403 || e.status === 409)) navigator.geolocation.clearWatch(watch);
      }
    };
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        const position = { lat: p.coords.latitude, lng: p.coords.longitude, at: new Date(p.timestamp).toISOString() };
        setState((s) => ({ kind: 'on', lastSent: s.kind === 'on' ? s.lastSent : null, position }));
        if (Date.now() - lastSent < SEND_EVERY_MS) return;
        lastSent = Date.now();
        void send(p, position);
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          navigator.geolocation.clearWatch(watch);
          setState({ kind: 'error', message: 'Location is blocked for this site. Allow it in your browser settings, then switch sharing off and on again.' });
        } else setState({ kind: 'error', message: 'Your position is not available right now. We keep trying.' });
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watch);
      setState(STARTING);
    };
  }, [active, supported, id]);

  const shown: SharingState = !active ? { kind: 'off' } : supported ? state : { kind: 'error', message: 'This browser cannot share a location. Status updates still work.' };
  return { state: shown, trackable, consented };
}
