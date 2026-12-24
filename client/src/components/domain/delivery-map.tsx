import { ASSIGNMENT_STATUS, type AssignmentDTO, type TrackingPointDTO } from '@milbaant/shared';
import { formatAgo } from '@/lib/format';
import { MapView, type MapPin } from './map';

/** Pins for deliveries. A volunteer pin exists only when that person has shared a real position. */
export function deliveryPins(tasks: AssignmentDTO[], linkTo?: (t: AssignmentDTO) => string): MapPin[] {
  return tasks.flatMap((t) => {
    const popup = (title: string, text: string) => (
      <>
        <strong>{title}</strong>
        <span className="block">{text}</span>
        <span className="block text-ink-500">{ASSIGNMENT_STATUS[t.status].label}</span>
        {linkTo && (
          <a href={linkTo(t)} className="font-semibold">
            Open donation
          </a>
        )}
      </>
    );
    const pins: MapPin[] = [];
    if (t.pickup.location) pins.push({ id: `${t.id}-p`, kind: 'pickup', position: t.pickup.location, label: `Pickup: ${t.donation.title}`, approximate: !t.pickup.exactLocation, popup: popup('Pickup', t.donation.title) });
    if (t.dropoff.location) pins.push({ id: `${t.id}-d`, kind: 'dropoff', position: t.dropoff.location, label: `Delivery in ${t.dropoff.area?.name ?? 'the area'}`, approximate: !t.dropoff.exactLocation, popup: popup('Delivery', t.dropoff.area?.name ?? '') });
    if (t.lastLocation) pins.push({ id: `${t.id}-v`, kind: 'volunteer', position: t.lastLocation, label: `${t.volunteer.name}, last seen ${formatAgo(t.lastLocation.recordedAt)}`, popup: popup(t.volunteer.name, `Last shared position, ${formatAgo(t.lastLocation.recordedAt)}`) });
    return pins;
  });
}

export function DeliveryMap({ tasks, path, className, linkTo }: { tasks: AssignmentDTO[]; path?: TrackingPointDTO[]; className?: string; linkTo?: (t: AssignmentDTO) => string }) {
  return <MapView label="Delivery map" pins={deliveryPins(tasks, linkTo)} {...(path ? { path } : {})} {...(className ? { className } : {})} />;
}
