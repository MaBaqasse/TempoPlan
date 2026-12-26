// P3 : Objectifs court et long terme, priorites
import { useState } from 'react'
import toast from 'react-hot-toast'
import Button from '@/components/ui/Button'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import Modal from '@/components/ui/Modal'
import { Tabs, TabPanel } from '@/components/ui/Tabs'
import GoalCard from '@/features/goals/GoalCard'
import GoalForm from '@/features/goals/GoalForm'
import { useActivities } from '@/features/activities/useActivities'
import { goalDeadline, isAtRisk, spreadSubtasks, suggestSubtasks } from '@/lib/goalPlanning'
import { priorityScore } from '@/lib/priority'
import { createGoal, deleteGoal, getGoalProgress, listGoals, updateGoal } from '@/services/goalsService'
import { getSettings } from '@/services/settingsService'

export default function Goals() {
  const { activities, load, addActivity, updateActivity, completeActivity } = useActivities()
  const [goals, setGoals] = useState(() => listGoals())
  const [tab, setTab] = useState('court_terme')
  const [editing, setEditing] = useState(null) // null | 'new' | objectif
  const [toDelete, setToDelete] = useState(null)
  const settings = getSettings()
  const visible = goals.filter((g) => g.type === tab).sort((a, b) => priorityScore(b) - priorityScore(a))

  function save(data) {
    const payload = { ...data, deadline: data.deadline && goalDeadline(data.deadline) }
    const res = editing === 'new' ? createGoal(payload) : updateGoal(editing.id, payload)
    if (!res.ok) return res.errors
    setGoals(listGoals())
    setTab(res.goal.type)
    setEditing(null)
    toast.success('Objectif enregistré.')
    return {}
  }

  function addTask(goal, title, durationMin = 60) {
    const res = addActivity({
      title, durationMin, goalId: goal.id, type: 'flexible', deadline: goal.deadline,
      category: goal.type === 'long_terme' ? 'projet' : 'revision',
      priority: goal.importance >= 4 ? 'haute' : goal.importance === 3 ? 'moyenne' : 'basse',
    })
    if (!res.ok) toast.error('Sous-tâche non ajoutée.')
  }

  function decompose(goal) {
    const existing = new Set(activities.filter((a) => a.goalId === goal.id).map((a) => a.title))
    const added = suggestSubtasks(goal).filter(([title]) => !existing.has(title))
    added.forEach(([title, minutes]) => addTask(goal, title, minutes))
    toast(added.length ? `${added.length} étapes ajoutées.` : 'Les étapes proposées sont déjà là.')
  }

  function spread(goal) {
    const placements = spreadSubtasks(goal, activities, settings)
    placements.forEach((p) => updateActivity(p.id, { start: p.start }))
    toast(placements.length ? `${placements.length} sous-tâche(s) placée(s) dans le planning.` : 'Aucune sous-tâche à placer avant l’échéance.')
  }

  function toggle(task) {
    if (task.status === 'terminee') updateActivity(task.id, { status: 'a_faire', completedAt: null })
    else completeActivity(task.id)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Mes objectifs</h1>
        <Button onClick={() => setEditing('new')}>+ Nouvel objectif</Button>
      </div>
      <Tabs idPrefix="objectifs" value={tab} onChange={setTab}
        tabs={[{ id: 'court_terme', label: 'Court terme' }, { id: 'long_terme', label: 'Long terme' }]} />
      <TabPanel idPrefix="objectifs" value={tab}>
        {visible.length === 0 ? (
          <p className="rounded-card bg-primary-50 p-6 text-center">Fixez un premier objectif, par exemple : réussir l’examen de réseaux.</p>
        ) : (
          <ul className="grid gap-4">
            {visible.map((goal) => {
              const progress = getGoalProgress(goal.id, activities)
              return (
                <GoalCard key={goal.id} goal={goal} progress={progress}
                  tasks={activities.filter((a) => a.goalId === goal.id && a.status !== 'annulee')}
                  atRisk={isAtRisk(goal, progress, settings)}
                  onToggle={toggle} onAdd={(title) => addTask(goal, title)}
                  onDecompose={() => decompose(goal)} onSpread={() => spread(goal)}
                  onEdit={() => setEditing(goal)} onDelete={() => setToDelete(goal)} />
              )
            })}
          </ul>
        )}
      </TabPanel>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nouvel objectif' : 'Modifier l’objectif'}>
        <GoalForm goal={editing === 'new' ? null : editing} onSubmit={save} />
      </Modal>
      <ConfirmDialog open={toDelete !== null} onClose={() => setToDelete(null)} danger confirmLabel="Supprimer"
        title="Supprimer cet objectif ?" message="Ses sous-tâches restent dans vos activités."
        onConfirm={() => { deleteGoal(toDelete.id); setGoals(listGoals()); setToDelete(null); load() }} />
    </div>
  )
}
