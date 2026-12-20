// P4 : generation automatique du planning.
//
// generateSchedule(activities, settings, options) place les activites FLEXIBLES dans les creneaux
// libres, sans jamais deplacer les activites FIXES (ni celles qui sont en cours).
//
// Principe :
//   1. obstacles = activites fixes (recurrences developpees), activite en cours, terminees ignorees ;
//   2. les taches a placer sont ordonnees par trois strategies (priorite, echeance, mixte) ;
//   3. chaque tache est placee au plus tot, avant son echeance, dans les disponibilites de l'utilisateur,
//      en gardant pause + marge si possible (sinon pause seule, sinon aucune marge, jamais de chevauchement) ;
//   4. on garde la strategie qui place le plus de priorite (puis le moins de marges reduites).
//
// Retour (directement exploitable par l'interface) :
//   { schedule, placements, unscheduled, changes, stats, strategy, warnings }
import {
  HOUR,
  MIN,
  buildObstacles,
  getPriorityScore,
  isActive,
  isFixed,
  intervalOf,
  normalizeSettings,
  placeTasks,
  roundUpToStep,
  toLocalISO,
  toMs,
  REASON_MESSAGES,
} from '@/lib/planningCore'

const STRATEGIES = {
  priority: (a, b) => b.score - a.score || a.deadline - b.deadline || b.durationMin - a.durationMin,
  deadline: (a, b) => a.deadline - b.deadline || b.score - a.score || b.durationMin - a.durationMin,
  hybrid: (a, b) => b.urgent - a.urgent || b.score - a.score || a.deadline - b.deadline,
}

const TIER_LABEL = ['full', 'reduced', 'none']

// Activites flexibles a (re)placer : a faire / en cours, pas deja en train de se derouler.
function isRunning(a, now) {
  const iv = intervalOf(a)
  return a.status === 'en_cours' && iv && iv.start <= now && now < iv.end
}

export function selectFlexibleTasks(activities, now, { keepPlaced = false } = {}) {
  return (Array.isArray(activities) ? activities : []).filter((a) => {
    if (!isActive(a) || isFixed(a)) return false
    if (isRunning(a, now)) return false
    if (!(Number(a.durationMin) > 0)) return false
    if (keepPlaced) {
      const iv = intervalOf(a)
      if (iv && iv.start >= now) return false
    }
    return true
  })
}

function rank(tasks, now, priorityFn) {
  return tasks.map((t) => {
    const deadline = Number.isNaN(toMs(t.deadline)) ? Infinity : toMs(t.deadline)
    const score = getPriorityScore(t, now, priorityFn)
    const slackH = (deadline - now) / HOUR - Number(t.durationMin) / 60
    const urgent = slackH < 24 ? 1 : 0
    return { task: t, deadline, score, durationMin: Number(t.durationMin), urgent }
  })
}

function evaluate(result) {
  const weight = result.placed.reduce((sum, p) => sum + 10 + p.score, 0)
  const reduced = result.placed.filter((p) => p.tier > 0).length
  const lateness = result.placed.reduce((sum, p) => sum + p.start / HOUR, 0)
  return { weight, reduced, lateness }
}

function better(a, b) {
  if (!b) return true
  if (a.weight !== b.weight) return a.weight > b.weight
  if (a.reduced !== b.reduced) return a.reduced < b.reduced
  return a.lateness < b.lateness
}

/**
 * @param {Array} activities Activites de l'utilisateur (listActivities()).
 * @param {object} settings Parametres (getSettings()) ; un objet vide donne les valeurs par defaut.
 * @param {object} [options]
 * @param {Date|number|string} [options.now] Instant de depart (defaut : maintenant).
 * @param {number} [options.horizonDays=60] Horizon maximal de planification.
 * @param {boolean} [options.keepPlaced=false] Si vrai, les flexibles deja placees dans le futur ne bougent pas.
 * @param {Function} [options.priorityFn] Score de priorite (defaut : priorityScore de P3).
 */
export function generateSchedule(activities, settings, options = {}) {
  const now = roundUpToStep(toMs(options.now ?? new Date()))
  const horizonMs = (options.horizonDays ?? 60) * 24 * HOUR
  const cfg = normalizeSettings(settings)
  const list = Array.isArray(activities) ? activities : []
  const warnings = []

  const tasks = selectFlexibleTasks(list, now, options)
  const taskIds = tasks.map((t) => t.id)

  // Obstacles : tout ce qui est actif et ne fait pas partie des taches a placer.
  const obstacles = buildObstacles(list, { fromMs: now, toMs: now + horizonMs, ignoreIds: taskIds })

  // Taches fixes qui se chevauchent entre elles : on ne les deplace pas, on previent.
  const fixedList = obstacles.filter((o) => o.fixed)
  for (let i = 0; i < fixedList.length; i++) {
    for (let j = i + 1; j < fixedList.length; j++) {
      const a = fixedList[i]
      const b = fixedList[j]
      if (a.id !== b.id && a.start < b.end && b.start < a.end && b.start >= now - 24 * HOUR) {
        warnings.push({ type: 'fixed_overlap', ids: [a.id, b.id], message: `Les activités fixes « ${a.activity.title} » et « ${b.activity.title} » se chevauchent ; elles ne sont pas modifiées.` })
      }
    }
  }

  // Strategies
  const ranked = rank(tasks, now, options.priorityFn)
  let best = null
  let bestName = 'priority'
  for (const [name, cmp] of Object.entries(STRATEGIES)) {
    const ordered = [...ranked].sort(cmp).map((r) => r.task)
    const result = placeTasks(ordered, obstacles, cfg, { now, horizonMs, priorityFn: options.priorityFn })
    const value = evaluate(result)
    if (better(value, best?.value)) {
      best = { result, value }
      bestName = name
    }
  }
  const result = best?.result ?? { placed: [], unplaced: [] }

  const placements = result.placed
    .map((p) => {
      const startISO = toLocalISO(p.start)
      return {
        id: p.task.id,
        activity: { ...p.task, start: startISO },
        start: startISO,
        end: toLocalISO(p.end),
        startMs: p.start,
        endMs: p.end,
        durationMin: Number(p.task.durationMin),
        score: Math.round(p.score),
        margin: TIER_LABEL[p.tier],
        moved: p.task.start !== startISO,
        previousStart: p.task.start ?? null,
      }
    })
    .sort((a, b) => a.startMs - b.startMs)

  const unscheduled = result.unplaced.map((u) => ({
    id: u.task.id,
    activity: u.task,
    reason: u.reason,
    message: REASON_MESSAGES[u.reason] ?? REASON_MESSAGES.no_slot,
  }))

  // Planning complet, chronologique : fixes (et activites en cours) + flexibles placees.
  const placedIds = new Set(taskIds)
  const kept = list
    .filter((a) => isActive(a) && !placedIds.has(a.id) && intervalOf(a))
    .map((a) => ({ id: a.id, activity: a, start: a.start, end: toLocalISO(intervalOf(a).end), startMs: intervalOf(a).start, endMs: intervalOf(a).end, durationMin: Number(a.durationMin), fixed: isFixed(a), flexible: !isFixed(a) }))
  const schedule = [
    ...kept,
    ...placements.map((p) => ({ ...p, fixed: false, flexible: true })),
  ].sort((a, b) => a.startMs - b.startMs)

  const changes = placements
    .filter((p) => p.moved)
    .map((p) => ({ id: p.id, kind: p.previousStart ? 'moved' : 'placed', from: p.previousStart, to: p.start }))
  for (const u of unscheduled) {
    if (u.activity.start) changes.push({ id: u.id, kind: 'unplaced', from: u.activity.start, to: null })
  }

  const stats = {
    flexibleCount: tasks.length,
    placedCount: placements.length,
    unscheduledCount: unscheduled.length,
    movedCount: placements.filter((p) => p.moved).length,
    reducedMargins: placements.filter((p) => p.margin !== 'full').length,
    totalPlacedMinutes: placements.reduce((s, p) => s + p.durationMin, 0),
    complete: unscheduled.length === 0,
  }
  if (!stats.complete) {
    warnings.push({ type: 'incomplete', message: `${unscheduled.length} tâche(s) n’ont pas pu être placées.` })
  }
  if (stats.reducedMargins > 0) {
    warnings.push({ type: 'reduced_margins', message: `${stats.reducedMargins} tâche(s) sont placées avec des pauses ou marges réduites.` })
  }

  return { schedule, placements, unscheduled, changes, stats, strategy: bestName, warnings, generatedAt: toLocalISO(now) }
}

export { MIN }
