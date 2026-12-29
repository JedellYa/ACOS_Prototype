import { useStore } from '../state/store'
import { ROLES } from '../domain/types'
import { MockTag } from './MockTag'

export function RoleSwitch() {
  const { state, dispatch } = useStore()
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Demo role switch">
      <span className="text-xs text-[var(--acos-muted)]">Acting as</span>
      <div className="inline-flex overflow-hidden border border-[var(--acos-line)]">
        {ROLES.map((r) => (
          <button
            key={r}
            aria-pressed={state.role === r}
            onClick={() => dispatch({ type: 'role', role: r })}
            className={`px-2.5 py-1 text-xs font-medium ${state.role === r ? 'bg-[var(--acos-purple)] text-[var(--acos-on-purple)]' : 'bg-white text-[var(--acos-ink)] hover:bg-[var(--acos-tbd-bg)]  '}`}
          >
            {r}
          </button>
        ))}
      </div>
      <MockTag kind="simulated">Demo roles</MockTag>
    </div>
  )
}
