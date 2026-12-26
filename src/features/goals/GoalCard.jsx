// P3 : Carte d'objectif
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import { formatDateTime } from '@/features/activities/activityUtils'
import { priorityScore } from '@/lib/priority'
import PriorityBadge from './PriorityBadge'
import SubtaskList from './SubtaskList'

export default function GoalCard({ goal, tasks, progress, atRisk, onToggle, onAdd, onDecompose, onSpread, onEdit, onDelete }) {
  const score = priorityScore(progress.percent === 100 ? { status: 'terminee' } : goal)
  return (
    <Card as="li" title={goal.title} description={`Échéance : ${formatDateTime(goal.deadline)}`} action={<PriorityBadge score={score} />}>
      {goal.description && <p className="mb-3 text-muted">{goal.description}</p>}
      <div className="flex items-center gap-3">
        <progress className="h-2 flex-1 accent-primary-500" max="100" value={progress.percent} aria-label="Progression" />
        <span className="text-sm">{progress.done}/{progress.total} ({progress.percent} %)</span>
      </div>
      {atRisk && <p role="alert" className="mt-2 text-sm text-red-700">Cet objectif risque de ne pas être terminé à temps.</p>}
      <SubtaskList tasks={tasks} onToggle={onToggle} onAdd={onAdd} />
      <div className="mt-4 flex flex-wrap gap-2 [&>button]:px-3 [&>button]:py-1.5 [&>button]:text-sm">
        <Button variant="light" onClick={onDecompose}>Décomposer en étapes</Button>
        <Button variant="light" onClick={onSpread}>Répartir sur la semaine</Button>
        <Button variant="secondary" onClick={onEdit}>Modifier</Button>
        <Button variant="secondary" onClick={onDelete}>Supprimer</Button>
      </div>
    </Card>
  )
}
