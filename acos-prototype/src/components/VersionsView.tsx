import { useState } from 'react'
import { changedKeys, fmtTime } from '../domain/versions'
import { ELEMENT_LABELS } from '../domain/types'
import { useStore } from '../state/store'
import { DiffText } from './DiffView'
import { MockTag } from './MockTag'

export function VersionsView() {
  const { state, dispatch } = useStore()
  const { versions, elements, audit } = state
  const [selId, setSelId] = useState<string | null>(null)
  const [mode, setMode] = useState<'prev' | 'current'>('prev')
  if (!elements) return null

  const sel = versions.find((v) => v.id === selId) ?? versions[versions.length - 1]
  const idx = versions.findIndex((v) => v.id === sel.id)
  const prev = idx > 0 ? versions[idx - 1] : null
  const baseEls = mode === 'prev' ? prev?.elements : elements
  const fromLabel = mode === 'prev' ? (prev ? `version ${prev.n}` : null) : 'current draft'
  const keys = baseEls ? changedKeys(mode === 'prev' ? baseEls : sel.elements, mode === 'prev' ? sel.elements : baseEls) : []
  const unsaved = versions.length > 0 && changedKeys(versions[versions.length - 1].elements, elements).length > 0

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
      <section aria-label="Version history" className="space-y-2">
        <h2 className="text-base font-semibold">Versions</h2>
        {unsaved && (
          <p className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            The working draft has unsaved edits compared with the latest version.
          </p>
        )}
        <ul className="space-y-1.5">
          {[...versions].reverse().map((v) => (
            <li key={v.id}>
              <button
                onClick={() => setSelId(v.id)}
                aria-pressed={sel.id === v.id}
                className={`w-full rounded border p-2 text-left text-sm ${sel.id === v.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 bg-white hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900'}`}
              >
                <b>Version {v.n}</b> <span className="text-xs text-slate-500">· {v.author} · {fmtTime(v.ts)}</span>
                <span className="block text-xs text-slate-600 dark:text-slate-300">{v.note}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Version comparison" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-base font-semibold">Version {sel.n} – changes</h2>
          <label className="text-xs">
            Compare against{' '}
            <select value={mode} onChange={(e) => setMode(e.target.value as 'prev' | 'current')} className="rounded border border-slate-300 bg-white px-1 py-0.5 dark:border-slate-600 dark:bg-slate-900">
              <option value="prev">previous version</option>
              <option value="current">current draft</option>
            </select>
          </label>
          <button
            onClick={() => dispatch({ type: 'restore', id: sel.id })}
            disabled={state.role !== 'Creator' || changedKeys(sel.elements, elements).length === 0}
            title={state.role !== 'Creator' ? 'Switch to Creator to restore' : 'Restores unlocked, unapproved elements as a new version'}
            className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
          >
            Restore version {sel.n}
          </button>
        </div>
        {!baseEls && <p className="text-sm text-slate-500">Version 1 has no earlier version to compare against.</p>}
        {baseEls && keys.length === 0 && <p className="text-sm text-slate-500">No differences versus {fromLabel}.</p>}
        {baseEls &&
          keys.map((k) => (
            <div key={k} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-1 text-xs font-semibold">{ELEMENT_LABELS[k]}</div>
              {mode === 'prev' ? <DiffText a={baseEls[k].text} b={sel.elements[k].text} /> : <DiffText a={sel.elements[k].text} b={baseEls[k].text} />}
            </div>
          ))}
        {baseEls && keys.length > 0 && (
          <p className="text-xs text-slate-500">
            {mode === 'prev' ? `Showing version ${sel.n} relative to ${fromLabel}.` : `Showing the current draft relative to version ${sel.n}.`}{' '}
            <mark className="diff-add">added</mark> <span className="diff-del">removed</span>
          </p>
        )}

        <h2 className="pt-3 text-base font-semibold">
          Audit log <MockTag kind="simulated">In-browser only</MockTag>
        </h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800">
              <tr>
                <th className="px-2 py-1.5">Time</th>
                <th className="px-2 py-1.5">Role</th>
                <th className="px-2 py-1.5">Action</th>
                <th className="px-2 py-1.5">Detail</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="whitespace-nowrap px-2 py-1">{fmtTime(a.ts)}</td>
                  <td className="px-2 py-1">{a.role}</td>
                  <td className="px-2 py-1 font-medium">{a.action}</td>
                  <td className="px-2 py-1">{a.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
