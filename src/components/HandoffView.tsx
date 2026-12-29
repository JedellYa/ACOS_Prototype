import { ELEMENT_KEYS, ELEMENT_LABELS } from '../domain/types'
import { useStore } from '../state/store'
import { GcosThumb } from './GcosPanel'
import { MockTag, NotImplemented } from './MockTag'

const BOUNDARY: { area: string; acos: string; outside: string }[] = [
  { area: 'Written content', acos: 'Draft, review, rule-check and approve retailer-specific text (this prototype)', outside: '—' },
  { area: 'Product master data', acos: 'Reads facts as inputs (sample data here)', outside: 'Source system ownership: to be defined' },
  { area: 'Images and creative assets', acos: 'Not covered', outside: 'GCOS / creative process: to be defined' },
  { area: 'Publishing to retailers', acos: 'Not covered', outside: 'Syndication path: to be defined' },
]

const OPEN_QUESTIONS = [
  'How is text that appears inside images handled when written copy changes?',
  'Where does image alt text get written, reviewed and stored?',
  'How are enhanced / rich content modules (A+ style) covered?',
  'What is the creative impact when approved text changes after creative work has started?',
]

export function BoundaryTable() {
  return (
    <div className="overflow-x-auto border border-[var(--acos-line)] bg-[var(--acos-bg)]">
      <table className="w-full text-left text-sm">
        <thead className="bg-[var(--acos-tbd-bg)] text-xs ">
          <tr>
            <th className="px-3 py-2">Area</th>
            <th className="px-3 py-2">ACOS (concept)</th>
            <th className="px-3 py-2">Outside this prototype</th>
          </tr>
        </thead>
        <tbody>
          {BOUNDARY.map((r) => (
            <tr key={r.area} className="border-t border-[var(--acos-line-soft)]">
              <td className="px-3 py-1.5 font-medium">{r.area}</td>
              <td className="px-3 py-1.5">{r.acos}</td>
              <td className="px-3 py-1.5 text-[var(--acos-muted)]">{r.outside}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function HandoffView() {
  const { state, dispatch } = useStore()
  if (!state.elements || !state.packageApproval) {
    return (
      <div className="mx-auto max-w-xl border border-dashed border-[var(--acos-tbd-line)] p-6 text-center text-sm">
        Handoff is available once the package is approved (step 7).
        <div className="mt-3">
          <button onClick={() => dispatch({ type: 'view', view: 7 })} className="bg-[var(--acos-purple)] px-3 py-1.5 text-[var(--acos-on-purple)]">Go to approval</button>
        </div>
      </div>
    )
  }
  const els = state.elements
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">Handoff and the ACOS / GCOS boundary</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="border border-[var(--acos-deep)] bg-white p-4  ">
          <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
            Approved copy (ACOS) <MockTag kind="works" />
          </h3>
          {state.asset && (
            <div className="mb-3 flex items-start gap-3 border-b border-[var(--acos-line-soft)] pb-3">
              <GcosThumb delivered={state.asset.status === 'delivered'} />
              <div className="min-w-0 text-xs">
                <p className="font-semibold">Image from GCOS</p>
                <p className="font-mono text-[var(--acos-muted)]">
                  {state.asset.assetId ?? 'awaiting GCOS'} · {state.asset.spec.aspect} · {state.asset.spec.px}px
                </p>
                <p className="mt-1 text-[var(--acos-deep)]">
                  ✓ Reviewed by {state.asset.reviewedBy} · approved by {state.asset.approvedBy}
                </p>
                <p className="mt-0.5 text-[var(--acos-muted)]">Travels with the copy. The asset itself is simulated.</p>
              </div>
            </div>
          )}
          <dl className="space-y-2 text-sm">
            {ELEMENT_KEYS.map((k) => (
              <div key={k}>
                <dt className="text-xs font-semibold text-[var(--acos-muted)]">{ELEMENT_LABELS[k]}</dt>
                <dd>{els[k].text}</dd>
              </div>
            ))}
          </dl>
          <button
            onClick={() => dispatch({ type: 'handoff' })}
            className="mt-4 bg-[var(--acos-purple)] px-3 py-1.5 text-sm font-medium text-[var(--acos-on-purple)]"
          >
            Mark ready for handoff (simulated)
          </button>
          {state.handoffDone && (
            <p className="mt-2 text-sm text-[var(--acos-deep)]" role="status">
              ✓ Recorded in the audit log. Nothing was sent anywhere.
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Outside this prototype</h3>
          <NotImplemented title="GCOS">Creative / content operations. Interface to be defined.</NotImplemented>
          <NotImplemented title="Content repositories">Where approved content is stored. To be defined.</NotImplemented>
          <NotImplemented title="TAP">Named only. Not described or modelled here.</NotImplemented>
          <NotImplemented title="Syndication">Delivery to retailers. To be defined.</NotImplemented>
        </section>
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Boundary</h3>
        <BoundaryTable />
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Open questions</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {OPEN_QUESTIONS.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
