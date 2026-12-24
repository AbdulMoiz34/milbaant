import { CONDITION_LABEL, DEFAULT_CATEGORIES, formatQuantity, type DonationDraft, type DraftField, type ParsedField, type VoiceParseResult } from '@milbaant/shared';
import { cn } from '@/lib/cn';
import { formatWhen } from '@/lib/format';

export const DRAFT_LABEL: Record<DraftField, string> = {
  itemName: 'Item',
  categorySlug: 'Category',
  quantity: 'Quantity',
  boxes: 'Boxes',
  servings: 'Feeds',
  condition: 'Condition',
  preparedAt: 'Prepared',
  safeUntil: 'Safe until',
  pickupAddress: 'Pickup from',
  areaSlug: 'Area',
  pickupStart: 'Pickup after',
  pickupBy: 'Pickup before',
};

export function draftValue(field: DraftField, draft: DonationDraft): string | null {
  switch (field) {
    case 'quantity':
      return draft.quantity.value ? formatQuantity(draft.quantity.value.amount, draft.quantity.value.unit) : null;
    case 'categorySlug':
      return DEFAULT_CATEGORIES.find((c) => c.slug === draft.categorySlug.value)?.name ?? draft.categorySlug.value;
    case 'condition':
      return draft.condition.value ? CONDITION_LABEL[draft.condition.value] : null;
    case 'servings':
      return draft.servings.value ? `${draft.servings.value} people` : null;
    case 'preparedAt':
    case 'safeUntil':
    case 'pickupBy':
    case 'pickupStart':
      return draft[field].value ? formatWhen(draft[field].value) : null;
    default: {
      const value = (draft[field] as ParsedField<string | number>).value;
      return value === null ? null : String(value);
    }
  }
}

const SHOWN: DraftField[] = ['itemName', 'quantity', 'categorySlug', 'condition', 'preparedAt', 'safeUntil', 'pickupAddress', 'pickupBy'];

/** What was understood, with the exact words behind each value. Gaps are named, never filled. */
export function DraftSummary({ result, className }: { result: VoiceParseResult; className?: string }) {
  return (
    <dl className={cn('divide-y divide-line', className)}>
      {SHOWN.map((field) => {
        const f = result.draft[field] as ParsedField<unknown>;
        const value = draftValue(field, result.draft);
        const needed = result.missing.includes(field);
        if (!value && !needed) return null;
        return (
          <div key={field} className="grid grid-cols-[7.5rem_1fr] gap-x-4 py-2.5">
            <dt className="text-sm text-ink-500">{DRAFT_LABEL[field]}</dt>
            <dd>
              {value ? (
                <>
                  <span className="font-semibold">{value}</span>
                  {f.evidence && field !== 'categorySlug' && (
                    <span className="block text-xs text-ink-500">
                      from “<bdi>{f.evidence}</bdi>”
                    </span>
                  )}
                </>
              ) : (
                <span className="font-semibold text-accent-700">{f.note ?? 'Not mentioned, so the app will ask'}</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
