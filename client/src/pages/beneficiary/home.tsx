import { ChevronRight, ClipboardList, HandHeart } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { REQUEST_FLOW, REQUEST_STATUS, formatQuantity, type RequestDTO } from '@milbaant/shared';
import { CategoryIcon } from '@/components/domain/category-icon';
import { Button } from '@/components/ui/button';
import { DemoTag, EmptyState, PageHeader, Pagination, QueryView, StatusChip } from '@/components/ui/display';
import { Segmented } from '@/components/ui/form';
import { useRequests } from '@/features/requests';
import { useAccount } from '@/features/session';
import { cn } from '@/lib/cn';
import { formatAgo } from '@/lib/format';

export function BeneficiaryHomePage() {
  const me = useAccount();
  const open = useRequests({ group: 'active', pageSize: 20 });
  return (
    <div className="max-w-3xl text-lg">
      <title>Home</title>
      <PageHeader title={`Hello, ${me.name.split(' ')[0]}`} />
      <Link to="/beneficiary/new" className="group flex items-center gap-5 rounded-xl bg-brand-900 p-6 text-white hover:bg-brand-800 sm:p-8">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-accent-500 text-brand-950 sm:size-20">
          <HandHeart className="size-8 sm:size-10" aria-hidden />
        </span>
        <span className="flex-1">
          <span className="font-display block text-2xl leading-tight sm:text-3xl">Ask for help</span>
          <span lang="ur" className="urdu mt-1 block w-fit text-xl text-white/85">
            مدد مانگیں
          </span>
        </span>
        <ChevronRight className="size-7 text-white/70" aria-hidden />
      </Link>
      <h2 className="mt-9 mb-3 text-xl font-bold">Your open requests</h2>
      <QueryView query={open}>
        {(data) =>
          data.items.length ? (
            <ul className="grid gap-4">
              {data.items.map((r) => (
                <RequestCard key={r.id} request={r} />
              ))}
            </ul>
          ) : (
            <EmptyState icon={ClipboardList} title="No open requests">
              When you ask for food or other essentials, you can follow your request here.
            </EmptyState>
          )
        }
      </QueryView>
      <p className="mt-6">
        <Link to="/beneficiary/requests?view=closed" className="font-semibold text-brand-800 underline underline-offset-4">
          See finished requests
        </Link>
      </p>
    </div>
  );
}

function RequestCard({ request: r }: { request: RequestDTO }) {
  const waiting = r.status === 'delivered';
  const at = waiting ? REQUEST_FLOW.length - 2 : REQUEST_FLOW.indexOf(r.status);
  const stopped = r.status === 'rejected' || r.status === 'cancelled';
  return (
    <li className={cn('relative rounded-lg border bg-surface p-5 hover:bg-paper', waiting ? 'border-accent-500 ring-1 ring-accent-500' : 'border-line')}>
      <div className="flex gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700">
          <CategoryIcon name={r.category.icon} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Link to={`/beneficiary/requests/${r.id}`} className="text-xl leading-tight font-bold after:absolute after:inset-0">
              {r.items}
            </Link>
            {r.isDemo && <DemoTag />}
          </div>
          <p className="text-base text-ink-700">
            {formatQuantity(r.quantity.amount, r.quantity.unit)} for {r.people} {r.people === 1 ? 'person' : 'people'}, asked {formatAgo(r.createdAt)}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <StatusChip meta={REQUEST_STATUS[r.status]} className="text-sm" />
        {waiting && (
          <Button asChild size="sm" variant="accent" className="relative">
            <Link to={`/beneficiary/requests/${r.id}`}>Confirm</Link>
          </Button>
        )}
      </div>
      {!stopped && (
        <ol aria-label={`Step ${at + 1} of ${REQUEST_FLOW.length}`} className="mt-3 flex gap-1.5">
          {REQUEST_FLOW.map((s, i) => (
            <li key={s} className={cn('h-2 flex-1 rounded-full', i < at || r.status === 'received' || (waiting && i === at) ? 'bg-brand-600' : i === at ? 'bg-accent-500' : 'bg-steel-200')} />
          ))}
        </ol>
      )}
    </li>
  );
}

export function MyRequestsPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'closed' ? 'closed' : 'open';
  const page = Number(params.get('page') ?? 1);
  const list = useRequests({ group: view === 'closed' ? 'closed' : 'active', page, pageSize: 10 });
  return (
    <div className="max-w-3xl text-lg">
      <title>My requests</title>
      <PageHeader
        title="My requests"
        actions={
          <Button asChild>
            <Link to="/beneficiary/new">Ask for help</Link>
          </Button>
        }
      />
      <Segmented label="Which requests?" value={view} onChange={(v) => setParams({ view: v })} options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Finished' }]} className="mb-4 w-fit" />
      <QueryView query={list}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="grid gap-4">
                {data.items.map((r) => (
                  <RequestCard key={r.id} request={r} />
                ))}
              </ul>
              <Pagination {...data} onPage={(p) => setParams({ view, page: String(p) })} />
            </>
          ) : (
            <EmptyState icon={ClipboardList} title={view === 'open' ? 'No open requests' : 'No finished requests yet'}>
              {view === 'open' ? 'Ask for help when you need something.' : 'Requests you have received are kept here.'}
            </EmptyState>
          )
        }
      </QueryView>
    </div>
  );
}
