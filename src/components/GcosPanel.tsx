import { CLAIMS, PRODUCTS, RETAILER_IMAGE_SPEC } from '../data/sampleData'
import { fmtTime } from '../domain/versions'
import { useStore } from '../state/store'
import { MockTag } from './MockTag'

/**
 * Optional local pack shot. Drop a file at src/assets/gcos-sample.(jpg|png|webp|svg)
 * and it appears in the slot; with no file the slot stays a labelled grey box.
 * Nothing is imported statically, so a missing file cannot break the build.
 */
const found = import.meta.glob('../assets/gcos-sample.*', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const SAMPLE_IMAGE: string | undefined = Object.values(found)[0]

const btn =
  'border border-[var(--acos-line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--acos-tbd-bg)] disabled:cursor-not-allowed disabled:opacity-40  '

export function GcosPanel() {
  const { state, dispatch, requestImage, assetBusy } = useStore()
  const els = state.elements
  if (!els) return null
  const product = PRODUCTS.find((p) => p.id === state.productId)!
  const asset = state.asset
  const creator = state.role === 'Creator'
  const usedClaims = CLAIMS.filter((c) => c.approved && c.phrases.some((p) => els.title.text.toLowerCase().includes(p) || els.highlight.text.toLowerCase().includes(p)))
  const titleChanged = !!asset && asset.titleAtRequest !== els.title.text

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-base font-semibold">
            Image brief for GCOS <MockTag kind="not-implemented">No GCOS interface exists</MockTag>
          </h2>
        </div>
        <p className="text-sm text-[var(--acos-muted)]">
          ACOS does not make images. This is the handover point: what ACOS would send to GCOS, assembled from the copy and sources on the Content tab.
          The field list below is a <b>proposal, not an agreed interface</b>.
        </p>

        <dl className="overflow-hidden border border-[var(--acos-line-soft)] bg-white text-sm  ">
          <Row label="Product">{product.name}</Row>
          <Row label="GTIN">
            <span className="font-mono text-xs">{product.gtin ?? '—'}</span> <MockTag kind="placeholder" />
          </Row>
          <Row label="Retailer">{RETAILER_IMAGE_SPEC.retailer}</Row>
          <Row label="Image spec">
            {RETAILER_IMAGE_SPEC.aspect} · {RETAILER_IMAGE_SPEC.px} × {RETAILER_IMAGE_SPEC.px} px <MockTag kind="placeholder" />
          </Row>
          <Row label="Title">
            {els.title.text}
            {els.title.approved ? (
              <span className="ml-1 text-xs text-[var(--acos-deep)]">✓ approved</span>
            ) : (
              <span className="ml-1 text-xs text-[var(--acos-deep)] ">! not approved yet</span>
            )}
          </Row>
          <Row label="On-pack claims">
            {usedClaims.length ? usedClaims.map((c) => c.text).join(', ') : 'None detected in the title or highlight'}
          </Row>
          <Row label="Alt text">
            <span className="text-[var(--acos-muted)]">Not written anywhere yet</span>{' '}
            <MockTag kind="not-implemented">Open question: who writes it, where it is stored</MockTag>
          </Row>
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <button
            className="bg-[var(--acos-purple)] px-3 py-1.5 text-xs font-semibold text-[var(--acos-on-purple)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!creator || !!asset || assetBusy}
            onClick={requestImage}
            title={!creator ? 'Switch to Creator to raise the request' : asset ? 'A request already exists' : undefined}
          >
            {assetBusy ? 'Sending…' : 'Request image from GCOS'}
          </button>
          {asset && (
            <button className={btn} onClick={() => dispatch({ type: 'cancelAsset' })} disabled={assetBusy}>
              Cancel request
            </button>
          )}
          {!creator && <span className="text-xs text-[var(--acos-muted)]">Raising the request is a Creator action.</span>}
        </div>
        {!els.title.approved && !asset && (
          <p className="border border-[var(--acos-purple)] bg-[var(--acos-lilac)] px-2 py-1 text-xs text-[var(--acos-deep)]   ">
            The title is not approved yet. You can still raise the brief, but GCOS would be working from copy that may change.
          </p>
        )}
      </section>

      <aside className="space-y-3">
        <h3 className="text-base font-semibold">
          GCOS image supply <MockTag kind="mocked" />
        </h3>
        <div className="border border-[var(--acos-line-soft)] bg-white p-3  ">
          <Slot delivered={asset?.status === 'delivered'} busy={assetBusy} />
          <dl className="mt-3 space-y-1 text-xs">
            <SlotRow label="Status">
              {!asset && <span className="text-[var(--acos-muted)]">No asset requested</span>}
              {asset?.status === 'requested' && <span className="text-[var(--acos-deep)] ">Requested · awaiting GCOS</span>}
              {asset?.status === 'delivered' && <span className="text-[var(--acos-deep)]">✓ Delivered (simulated)</span>}
            </SlotRow>
            {asset?.status === 'delivered' && (
              <>
                <SlotRow label="Review">
                  {asset.reviewed ? (
                    <span className="text-[var(--acos-deep)]">✓ Reviewed by {asset.reviewedBy}</span>
                  ) : (
                    <span className="text-[var(--acos-muted)]">Not reviewed — Reviewer signs off in step 5</span>
                  )}
                </SlotRow>
                <SlotRow label="Approval">
                  {asset.approved ? (
                    <span className="text-[var(--acos-deep)]">✓ Approved by {asset.approvedBy}</span>
                  ) : (
                    <span className="text-[var(--acos-muted)]">{asset.reviewed ? 'Waiting on the Approver in step 7' : 'Blocked until it is reviewed'}</span>
                  )}
                </SlotRow>
              </>
            )}
            {asset && (
              <>
                <SlotRow label="Asset ID">
                  <span className="font-mono">{asset.assetId ?? '—'}</span>
                </SlotRow>
                <SlotRow label="Requested">
                  {fmtTime(asset.requestedAt)} by {asset.by}
                </SlotRow>
                {asset.deliveredAt && <SlotRow label="Delivered">{fmtTime(asset.deliveredAt)}</SlotRow>}
                <SlotRow label="Spec">
                  {asset.spec.aspect} · {asset.spec.px} px
                </SlotRow>
              </>
            )}
          </dl>
          {titleChanged && (
            <p className="mt-2 border border-[var(--acos-purple)] bg-[var(--acos-lilac)] px-2 py-1 text-xs text-[var(--acos-deep)]   ">
              ⚠ The title has changed since this image was requested. If the image carries that text, it is now out of date — one of the open questions on the handoff screen.
            </p>
          )}
        </div>
        <p className="border border-dashed border-[var(--acos-tbd-line)] p-2 text-xs text-[var(--acos-muted)]">
          Nothing was sent. GCOS is not integrated: no brief format, no transport and no sequencing have been agreed. The asset ID and delivery above are invented by this demo.
        </p>
      </aside>
    </div>
  )
}

/** Small square preview of the delivered asset, for the review list. */
export function GcosThumb({ delivered }: { delivered: boolean }) {
  if (!delivered || !SAMPLE_IMAGE) {
    return (
      <div className="flex h-20 w-20 shrink-0 items-center justify-center border border-dashed border-[var(--acos-tbd-line)] bg-[var(--acos-tbd-bg)] text-center text-[9px] text-[var(--acos-muted)]">
        {delivered ? 'No sample image file' : 'Image slot'}
      </div>
    )
  }
  return (
    <div className="relative h-20 w-20 shrink-0 border border-[var(--acos-line)] bg-white">
      <img src={SAMPLE_IMAGE} alt="Sample pack shot standing in for a GCOS-supplied asset" className="h-full w-full object-contain" />
      <span className="absolute inset-x-0 bottom-0 bg-[var(--acos-purple)] text-center text-[7px] font-bold text-[var(--acos-on-purple)]">SAMPLE</span>
    </div>
  )
}

function Slot({ delivered, busy }: { delivered: boolean; busy: boolean }) {
  const frame = 'relative flex aspect-square w-full items-center justify-center overflow-hidden border'
  if (busy) {
    return (
      <div className={`${frame} animate-pulse border-[var(--acos-line)] bg-[var(--acos-tbd-bg)] text-xs text-[var(--acos-muted)]  `} role="status">
        Waiting for GCOS…
      </div>
    )
  }
  if (!delivered) {
    return (
      <div className={`${frame} border-dashed border-[var(--acos-tbd-line)] bg-[var(--acos-tbd-bg)] text-xs text-[var(--acos-muted)]  `}>Image slot</div>
    )
  }
  if (!SAMPLE_IMAGE) {
    return (
      <div className={`${frame} flex-col gap-1 border-[var(--acos-line)] bg-[var(--acos-tbd-bg)] text-center text-xs text-[var(--acos-muted)]  `}>
        <span className="font-semibold text-[var(--acos-ink)] ">Asset delivered</span>
        <span className="px-4">No sample image file in this build — drop one at src/assets/gcos-sample.jpg</span>
      </div>
    )
  }
  return (
    <div className={`${frame} border-[var(--acos-line)] bg-white `}>
      <img src={SAMPLE_IMAGE} alt="Sample pack shot standing in for a GCOS-supplied asset" className="h-full w-full object-contain" />
      <span className="absolute left-1 top-1 bg-[var(--acos-purple)] px-1.5 py-0.5 text-[10px] font-bold text-black">SAMPLE · NOT A REAL ASSET</span>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-[var(--acos-line-soft)] px-3 py-1.5 last:border-0 ">
      <dt className="w-28 shrink-0 text-xs font-semibold text-[var(--acos-muted)]">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  )
}

function SlotRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-[var(--acos-muted)]">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  )
}
