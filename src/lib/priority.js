// P3 : score de priorite de 0 a 100 = importance (50) + urgence (40) + reports (10).
// Fonctionne pour une activite (priority) comme pour un objectif (importance 1 a 5).
const DAY = 24 * 60 * 60 * 1000

export function priorityScore(task, now = new Date()) {
  if (!task || task.status === 'terminee' || task.status === 'annulee') return 0
  const importance = task.importance ?? { basse: 2, moyenne: 3, haute: 4 }[task.priority] ?? 3
  let urgency = 5 // sans echeance
  if (task.deadline) {
    const days = (new Date(task.deadline) - now) / DAY
    urgency = days <= 0 ? 40 : Math.max(5, Math.round(40 * (1 - days / 14)))
  }
  const postponed = Math.min((task.postponedCount ?? 0) * 5, 10)
  return Math.min(100, importance * 10 + urgency + postponed)
}
