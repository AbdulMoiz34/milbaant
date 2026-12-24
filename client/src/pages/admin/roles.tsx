import { Check, ShieldCheck } from 'lucide-react';
import { PERMISSIONS, ROLES, ROLE_LABEL, permissionNeedsVerification, roleCan, type Permission } from '@milbaant/shared';
import { Notice, PageHeader } from '@/components/ui/display';

const GROUPS: { title: string; prefixes: string[] }[] = [
  { title: 'Donations', prefixes: ['donation'] },
  { title: 'Household requests', prefixes: ['request', 'receipt'] },
  { title: 'Matching and delivery', prefixes: ['allocation', 'assignment', 'tracking'] },
  { title: 'Trust', prefixes: ['volunteer', 'ngo', 'team', 'complaint'] },
  { title: 'Administration', prefixes: ['user', 'catalog', 'settings', 'report', 'audit'] },
];
const ALL = Object.keys(PERMISSIONS) as Permission[];

/** Reads the same table the API uses to allow or refuse every request. */
export function RolesPage() {
  return (
    <>
      <title>Roles</title>
      <PageHeader title="Roles" description="What each role may do. The server checks this on every request, so hiding a button is never the only protection." />
      <div role="region" aria-label="Permissions by role" tabIndex={0} className="relative overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[44rem] text-sm">
          <caption className="sr-only">Permissions by role</caption>
          <thead>
            <tr className="border-b border-line-strong">
              <th scope="col" className="px-5 py-3 text-left font-semibold">
                Permission
              </th>
              {ROLES.map((r) => (
                <th key={r} scope="col" className="w-28 px-2 py-3 text-center font-semibold">
                  {ROLE_LABEL[r]}
                </th>
              ))}
            </tr>
          </thead>
          {GROUPS.map((g) => (
            <tbody key={g.title} className="border-b border-line last:border-0">
              <tr className="bg-paper">
                <th scope="colgroup" colSpan={ROLES.length + 1} className="px-5 py-2 text-left font-bold text-brand-900">
                  {g.title}
                </th>
              </tr>
              {ALL.filter((p) => g.prefixes.includes(p.split(':')[0]!)).map((p) => (
                <tr key={p} className="border-t border-line">
                  <th scope="row" className="px-5 py-2.5 text-left font-medium">
                    {PERMISSIONS[p].label}
                    {permissionNeedsVerification(p) && <ShieldCheck className="ml-1.5 inline size-4 text-brand-600" role="img" aria-label="Only after verification" />}
                  </th>
                  {ROLES.map((r) => (
                    <td key={r} className="px-2 py-2.5 text-center">
                      {roleCan(r, p) ? <Check className="mx-auto size-5 text-brand-700" strokeWidth={2.75} role="img" aria-label="Allowed" /> : <span className="sr-only">Not allowed</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <div className="mt-5">
        <Notice icon={ShieldCheck} title="Verification comes first">
          Permissions with this sign work only after the NGO or volunteer has been verified, and stop when they are suspended. You can change the role of a person on their page under Users.
        </Notice>
      </div>
    </>
  );
}
