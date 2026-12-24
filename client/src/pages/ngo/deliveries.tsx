import { DeliveriesBoard } from '@/components/domain/deliveries-board';
import { PageHeader } from '@/components/ui/display';

export function NgoDeliveriesPage() {
  return (
    <>
      <title>Deliveries</title>
      <PageHeader title="Deliveries" description="Status updates arrive live. A volunteer appears on the map only after choosing to share their location." />
      <DeliveriesBoard base="/ngo" />
    </>
  );
}
