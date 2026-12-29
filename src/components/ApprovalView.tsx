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
  const asset = state.asset
  const imagePending = !!asset && asset.status === 'delivered' && !asset.approved
  const canApprove = isApprover && failing.length === 0 && unapproved.length === 0 && !imagePending
  const pa = state.packageApproval

  let why = ''
  if (!isApprover) why = 'Switch to the Approver role.'
  else if (failing.length) why = `${failing.length} element(s) fail rule checks.`
  else if (unapproved.length) why = `${unapproved.length} element(s) still need reviewer approval.`
  else if (imagePending)
    why = asset!.reviewed
      ? 'The image is reviewed but not approved. Approve it in the row above.'
      : 'The image has not been reviewed yet. The Reviewer signs it off in step 5 first.'

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h2 className="text-lg font-semibold">
        Approval <MockTag kind="simulated">Demo roles, no real sign-in</MockTag>
      </h2>
      <p className="text-sm text-[var(--acos-muted)]">
        Reviewers approve individual elements; an Approver signs off the whole package. Approval is blocked while any rule check fails, and any later edit withdraws it.
      </p>

      <div className="overflow-hidden border border-[var(--acos-line)] bg-[var(--acos-bg)]">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--acos-tbd-bg)] text-xs ">
            <tr>
              <th className="px-3 py-2">Element</th>
              <th className="px-3 py-2">Checks</th>
              <th className="px-3 py-2">Approval</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-t border-[var(--acos-line-soft)]">
                <td className="px-3 py-1.5">{ELEMENT_LABELS[r.k]}</td>
                <td className="px-3 py-1.5">
                  {r.failing ? (
                    <span className="text-[var(--acos-pink)]">✕ {r.reasons.map((x) => x.label).join(', ')}</span>
                  ) : (
                    <span className="text-[var(--acos-deep)]">✓ Passing</span>
                  )}
                </td>
                <td className="px-3 py-1.5">{r.approved ? '✓ Approved' : 'Pending'}</td>
              </tr>
            ))}
            {asset && (
              <tr className="border-t-2 border-[var(--acos-line)]">
                <td className="px-3 py-1.5">
                  Image <MockTag kind="mocked" />
                  <span className="block font-mono text-[11px] text-[var(--acos-muted)]">
                    {asset.assetId ?? 'awaiting GCOS'} · {asset.spec.aspect} · {asset.spec.px}px
                  </span>
                </td>
                <td className="px-3 py-1.5">
                  {asset.status !== 'delivered' ? (
                    <span className="text-[var(--acos-muted)]">Not delivered yet</span>
                  ) : asset.titleAtRequest !== els.title.text ? (
                    <span className="font-bold text-[var(--acos-pink)]">✕ Title changed since the request</span>
                  ) : (
                    <span className="text-[var(--acos-deep)]">✓ Matches the approved title</span>
                  )}
                  <span className="block text-[11px] text-[var(--acos-muted)]">
                    {asset.reviewed ? `Reviewed by ${asset.reviewedBy}` : 'Not reviewed yet'}
                  </span>
                </td>
                <td className="px-3 py-1.5">
                  {asset.approved ? (
                    <span className="flex flex-wrap items-center gap-2">
                      ✓ Approved by {asset.approvedBy}
                      <button
                        onClick={() => dispatch({ type: 'withdrawAsset' })}
                        disabled={!isApprover}
                        title={isApprover ? undefined : 'Only the Approver can withdraw this'}
                        className="border border-[var(--acos-line)] px-1.5 text-[11px] disabled:opacity-40"
                      >
                        Withdraw
                      </button>
                    </span>
                  ) : asset.status !== 'delivered' ? (
                    'Pending delivery'
                  ) : (
                    <button
                      onClick={() => dispatch({ type: 'approveAsset' })}
                      disabled={!isApprover || !asset.reviewed}
                      title={
                        !isApprover
                          ? 'Switch to Approver to sign the image off'
                          : !asset.reviewed
                            ? 'The Reviewer has not reviewed this image yet (step 5)'
                            : undefined
                      }
                      className="border border-[var(--acos-deep)] px-1.5 text-[11px] font-semibold text-[var(--acos-deep)] disabled:opacity-40"
                    >
                      Approve image
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!asset && (
        <p className="border border-dashed border-[var(--acos-tbd-line)] p-2 text-xs text-[var(--acos-muted)]">
          No image was requested for this package. The copy can still be approved — GCOS is not integrated, so imagery is optional in this demo. Raise one on the
          Imagery · GCOS tab in step 5.
        </p>
      )}

      <div className="border border-[var(--acos-line-soft)] bg-white p-4  ">
        {pa ? (
          <>
            <p className="font-semibold text-[var(--acos-deep)]">✓ Package approved by {pa.by} at {fmtTime(pa.ts)}</p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => dispatch({ type: 'view', view: 8 })} className="bg-[var(--acos-purple)] px-3 py-1.5 text-sm font-medium text-[var(--acos-on-purple)]">
                Go to handoff →
              </button>
              <button onClick={() => dispatch({ type: 'withdrawPackage' })} disabled={!isApprover} className="border border-[var(--acos-line)] px-3 py-1.5 text-sm disabled:opacity-40 ">
                Withdraw approval
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              onClick={() => dispatch({ type: 'approvePackage' })}
              disabled={!canApprove}
              className="bg-[var(--acos-deep)] px-4 py-2 text-sm font-semibold text-[var(--acos-on-purple)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Approve package
            </button>
            {!canApprove && <p className="mt-2 text-sm text-[var(--acos-muted)]" role="status">Blocked: {why}</p>}
          </>
        )}
      </div>
    </div>
  )
}
