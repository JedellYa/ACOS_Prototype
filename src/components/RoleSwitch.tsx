import { useStore } from '../state/store'
import { ROLES } from '../domain/types'
import { MockTag } from './MockTag'

export function RoleSwitch() {
  const { state, dispatch } = useStore()
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Demo role switch">
      <span className="text-xs text-slate-500 dark:text-slate-400">Acting as</span>
      <div className="inline-flex overflow-hidden rounded-md border border-slate-300 dark:border-slate-600">
        {ROLES.map((r) => (
          <button
            key={r}
            aria-pressed={state.role === r}
            onClick={() => dispatch({ type: 'role', role: r })}
            className={`px-2.5 py-1 text-xs font-medium ${state.role === r ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'}`}
          >
            {r}
          </button>
        ))}
      </div>
      <MockTag kind="simulated">Demo roles</MockTag>
    </div>
  )
}
