import { CLAIMS, GUIDELINES, RETAILER_RULES } from '../data/sampleData'
import { checkElement, hasFail } from '../domain/rules'
import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { fmtTime } from '../domain/versions'
import { useStore } from '../state/store'
import { MockTag } from './MockTag'

export function ApprovalView() {
  const { state, dispatch } = useStore()
  const els = state.elements
  if (!els) return null

  const rows = ELEMENT_KEYS.map((k) => {
    const checks = checkElement(k, els[k].text, RETAILER_RULES, CLAIMS, GUIDELINES)
    return { k, failing: hasFail(checks), approved: els[k].approved, reasons: checks.filter((c) => c.status === 'fail') }
  })
  const failing = rows.filter((r) => r.failing)
  const unapproved = rows.filter((r) => !r.approved)
  const isApprover = state.role === 'Approver'
  const canApprove = isApprover && failing.length === 0 && unapproved.length === 0
  const pa = state.packageApproval

  let why = ''
  if (!isApprover) why = 'Switch to the Approver role.'
  else if (failing.length) why = `${failing.length} element(s) fail rule checks.`
  else if (unapproved.length) why = `${unapproved.length} element(s) still need reviewer approval.`

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h2 className="text-lg font-semibold">
        Approval <MockTag kind="simulated">Demo roles, no real sign-in</MockTag>
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Reviewers approve individual elements; an Approver signs off the whole package. Approval is blocked while any rule check fails, and any later edit withdraws it.
      </p>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs dark:bg-slate-800">
            <tr>
              <th className="px-3 py-2">Element</th>
              <th className="px-3 py-2">Checks</th>
              <th className="px-3 py-2">Approval</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-t border-slate-200 dark:border-slate-700">
                <td className="px-3 py-1.5">{ELEMENT_LABELS[r.k]}</td>
                <td className="px-3 py-1.5">
                  {r.failing ? (
                    <span className="text-rose-700 dark:text-rose-400">✕ {r.reasons.map((x) => x.label).join(', ')}</span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400">✓ Passing</span>
                  )}
                </td>
                <td className="px-3 py-1.5">{r.approved ? '✓ Approved' : 'Pending'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        {pa ? (
          <>
            <p className="font-semibold text-emerald-700 dark:text-emerald-400">✓ Package approved by {pa.by} at {fmtTime(pa.ts)}</p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => dispatch({ type: 'view', view: 8 })} className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
                Go to handoff →
              </button>
              <button onClick={() => dispatch({ type: 'withdrawPackage' })} disabled={!isApprover} className="rounded border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-40 dark:border-slate-600">
                Withdraw approval
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              onClick={() => dispatch({ type: 'approvePackage' })}
              disabled={!canApprove}
              className="rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Approve package
            </button>
            {!canApprove && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300" role="status">Blocked: {why}</p>}
          </>
        )}
      </div>
    </div>
  )
}
