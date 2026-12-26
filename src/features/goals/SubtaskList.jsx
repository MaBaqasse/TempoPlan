// P3 : Liste de sous-taches (ce sont des activites avec goalId)
import { useState } from 'react'
import { formatDuration } from '@/features/activities/activityUtils'

export default function SubtaskList({ tasks, onToggle, onAdd }) {
  const [title, setTitle] = useState('')

  function submit(e) {
    e.preventDefault()
    if (!title.trim()) return
    onAdd(title)
    setTitle('')
  }

  return (
    <div className="mt-4 space-y-2">
      <ul className="space-y-1">
        {tasks.map((t) => (
          <li key={t.id}>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-primary-500" checked={t.status === 'terminee'} onChange={() => onToggle(t)} />
              <span className={t.status === 'terminee' ? 'flex-1 text-muted line-through' : 'flex-1'}>{t.title}</span>
              <span className="text-sm text-muted">{formatDuration(t.durationMin)}</span>
            </label>
          </li>
        ))}
      </ul>
      <form onSubmit={submit}>
        <input aria-label="Nouvelle sous-tâche" placeholder="Ajouter une sous-tâche (Entrée)" value={title} onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-lg border border-primary-200 px-3 py-2 text-sm" />
      </form>
    </div>
  )
}
