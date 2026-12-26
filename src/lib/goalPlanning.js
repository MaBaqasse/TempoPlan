// P3 : decomposition, repartition et risque d'un objectif (fonctions pures).
import { availabilityWindows, normalizeSettings, MIN } from '@/lib/planningCore'
import { generateSchedule } from '@/lib/scheduler'

const DAY = 24 * 60 * MIN

export function suggestSubtasks(goal) {
  const text = goal.title.toLowerCase()
  if (/examen|r[ée]vis|contr[ôo]le|concours/.test(text))
    return [['Relire le cours', 120], ['Faire une fiche de synthèse', 60], ['Faire les exercices', 120], ['Traiter un ancien examen', 90]]
  if (/projet|application|rapport|expos/.test(text))
    return [['Analyser le besoin', 60], ['Préparer le plan ou les maquettes', 90], ['Réaliser', 180], ['Relire et tester', 60]]
  return [['Préparer', 60], ['Réaliser', 120], ['Vérifier', 60]]
}

// Etale les sous-taches restantes sur 7 jours au plus. Renvoie [{ id, start }].
export function spreadSubtasks(goal, activities, settings, now = new Date()) {
  const todo = activities.filter((a) => a.goalId === goal.id && a.type === 'flexible' && a.status === 'a_faire')
  const ids = new Set(todo.map((a) => a.id))
  const busy = activities.filter((a) => a.start && !ids.has(a.id))
  const span = Math.max(1, Math.min(7, Math.ceil((new Date(goal.deadline) - now) / DAY)))
  const result = []
  todo.forEach((task, i) => {
    const offset = Math.floor((i * span) / todo.length)
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    const from = offset === 0 ? now : day
    const obstacles = busy.filter((a) => a.type === 'fixe' || new Date(a.start) >= from)
    const { placements } = generateSchedule([...obstacles, { ...task, start: null }], settings, { now: from, keepPlaced: true })
    const found = placements.find((p) => p.id === task.id)
    if (!found) return
    result.push({ id: task.id, start: found.start })
    busy.push({ ...task, start: found.start })
  })
  return result
}

// Risque : echeance passee, ou travail restant > la moitie du temps disponible avant elle.
export function isAtRisk(goal, progress, settings, now = new Date()) {
  if (progress.total > 0 && progress.percent === 100) return false
  const end = new Date(goal.deadline).getTime()
  if (end <= now.getTime()) return true
  const free = availabilityWindows(normalizeSettings(settings), now.getTime(), end)
    .reduce((sum, w) => sum + (w.end - w.start) / MIN, 0)
  return progress.remainingMinutes > free / 2
}

export const goalDeadline = (value) => (value.length === 10 ? `${value}T23:59` : value)
