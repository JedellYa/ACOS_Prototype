import { wordDiff } from '../domain/diff'

export function DiffText({ a, b }: { a: string; b: string }) {
  const parts = wordDiff(a, b)
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed">
      {parts.map((p, i) =>
        p.type === 'add' ? (
          <mark key={i} className="diff-add">
            {p.text}
          </mark>
        ) : p.type === 'del' ? (
          <span key={i} className="diff-del">
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  )
}
