import { MessageSquareWarning } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { ReportProblem } from '@/components/domain/bits';
import { ComplaintRow } from '@/components/domain/complaint-row';
import { EmptyState, PageHeader, Pagination, QueryView } from '@/components/ui/display';
import { useAccount } from '@/features/session';
import { useComplaints } from '@/features/support';

export function MyReportsPage() {
  const me = useAccount();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const list = useComplaints({ page, pageSize: 15 });
  return (
    <div className="max-w-3xl">
      <title>Reported problems</title>
      <PageHeader
        title="Reported problems"
        description={me.role === 'ngo' ? 'Problems you reported, and problems reported about your deliveries. The platform team answers here.' : 'What you reported, and what came of it.'}
        actions={<ReportProblem variant="primary" size="md" />}
      />
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {data.items.map((c) => (
                  <ComplaintRow key={c.id} complaint={c} />
                ))}
              </ul>
              <Pagination {...data} onPage={(p) => setParams({ page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={MessageSquareWarning} title="You have not reported a problem">
              To report something about one donation or delivery, open it and choose “Report a problem”.
            </EmptyState>
          )
        }
      </QueryView>
    </div>
  );
}
