// P4 : noyau commun du moteur de planification (fonctions pures, sans React ni localStorage).
// Utilise par scheduler.js, freeSlots.js et rescheduler.js.
//
// Modele de temps : les dates sont des textes ISO locaux "2026-11-24T14:00" (voir README).
// En interne on travaille en millisecondes ; toLocalISO() reconvertit pour l'interface.
//
// Marges et pauses (parametres de P1) :
//   - breakMinutes  : pause minimale laissee APRES chaque activite ;
//   - bufferPercent : marge de securite en % de la duree, ajoutee apres une activite flexible.
//   Trois niveaux d'exigence ("tier") : 0 = pause + marge, 1 = pause seule, 2 = aucune (jamais de chevauchement).
import { priorityScore } from '@/lib/priority'

export const MIN = 60 * 1000
export const HOUR = 60 * MIN
export const STEP_MIN = 5 // les debuts proposes sont arrondis a 5 minutes
export const TIERS = [0, 1, 2]

const pad = (n) => String(n).padStart(2, '0')

// ---------- Dates ----------
export function toMs(value) {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  if (typeof value !== 'string' || value === '') return NaN
  return new Date(value).getTime()
}

export function toLocalISO(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function startOfDay(ms) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function addDays(ms, n) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()).getTime()
}

// Minutes depuis minuit -> ms pour un jour donne (gere les changements d'heure)
function atMinutes(dayMs, minutes) {
  const d = new Date(dayMs)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes).getTime()
}

export function roundUpToStep(ms, step = STEP_MIN) {
  const stepMs = step * MIN
  return Math.ceil(ms / stepMs) * stepMs
}

export function dayKey(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function parseHM(value, fallback) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? ''))
  if (!m) return fallback
  return Number(m[1]) * 60 + Number(m[2])
}

// ---------- Parametres ----------
// Valeurs par defaut identiques a celles de settingsService (P1).
export function normalizeSettings(settings = {}) {
  const s = settings ?? {}
  const rawDays = Array.isArray(s.availability?.days) ? s.availability.days : [1, 2, 3, 4, 5]
  let startMin = parseHM(s.availability?.startTime, 8 * 60)
  let endMin = parseHM(s.availability?.endTime, 20 * 60)
  if (endMin <= startMin) {
    startMin = 8 * 60
    endMin = 20 * 60
  }
  const breakMin = Number.isFinite(Number(s.breakMinutes)) ? Math.max(0, Number(s.breakMinutes)) : 15
  const bufferPct = Number.isFinite(Number(s.bufferPercent)) ? Math.max(0, Number(s.bufferPercent)) : 15
  return { days: new Set(rawDays.map(Number)), startMin, endMin, breakMin, bufferPct }
}

// Fenetres de disponibilite [{ start, end }] entre fromMs et toMs (ms), un jour a la fois.
export function availabilityWindows(cfg, fromMs, toMs_) {
  const windows = []
  if (!(toMs_ > fromMs) || cfg.days.size === 0) return windows
  for (let day = startOfDay(fromMs); day < toMs_; day = addDays(day, 1)) {
    const jsDay = new Date(day).getDay() // 0 = dimanche
    const isoDay = jsDay === 0 ? 7 : jsDay // 1 = lundi ... 7 = dimanche
    if (!cfg.days.has(isoDay)) continue
    const start = Math.max(atMinutes(day, cfg.startMin), fromMs)
    const end = Math.min(atMinutes(day, cfg.endMin), toMs_)
    if (end > start) windows.push({ start, end })
  }
  return windows
}

// ---------- Statuts et activites ----------
export const isActive = (a) => a && a.status !== 'annulee' && a.status !== 'terminee'
export const isFixed = (a) => a?.type === 'fixe'

export function intervalOf(a) {
  const start = toMs(a?.start)
  const d = Number(a?.durationMin)
  if (Number.isNaN(start) || !(d > 0)) return null
  return { start, end: start + d * MIN }
}

// Marge laissee APRES une activite selon le niveau d'exigence.
export function marginMs(activity, tier, cfg) {
  if (tier >= 2) return 0
  const pause = cfg.breakMin * MIN
  if (tier === 1 || isFixed(activity)) return pause
  return pause + Math.ceil((Number(activity.durationMin) * cfg.bufferPct) / 100) * MIN
}

// ---------- Obstacles ----------
// Transforme les activites placees en "obstacles" { id, start, end, activity, fixed }.
// - ignore les annulees, les terminees et celles dont l'id est dans options.ignoreIds ;
// - developpe les recurrences "daily" / "weekly" des activites FIXES jusqu'a toMs.
export function buildObstacles(activities, { fromMs, toMs: until, ignoreIds = [] } = {}) {
  const ignored = new Set(ignoreIds)
  const out = []
  for (const a of Array.isArray(activities) ? activities : []) {
    if (!isActive(a) || ignored.has(a.id)) continue
    const iv = intervalOf(a)
    if (!iv) continue
    const base = { id: a.id, activity: a, fixed: isFixed(a) }
    out.push({ ...base, start: iv.start, end: iv.end })

    const stepDays = a.recurrence === 'daily' ? 1 : a.recurrence === 'weekly' ? 7 : 0
    if (stepDays && isFixed(a) && Number.isFinite(until)) {
      const length = iv.end - iv.start
      for (let k = 1; k < 400; k++) {
        const s = addDays(iv.start, stepDays * k)
        if (s >= until) break
        if (Number.isFinite(fromMs) && s + length <= fromMs) continue
        out.push({ ...base, start: s, end: s + length, occurrence: k })
      }
    }
  }
  return out.sort((x, y) => x.start - y.start)
}

// ---------- Trous libres ----------
// Trous ou une activite de duree `durationMs` et de marge `candMarginMs` peut etre posee.
// Renvoie [{ start, end, window, before, after }] triee ; before / after = obstacles voisins.
export function findGaps({ windows, obstacles, cfg, tier, durationMs, candMarginMs, minStart = -Infinity, maxEnd = Infinity }) {
  const gaps = []
  for (const w of windows) {
    const wStart = Math.max(w.start, minStart)
    const wEnd = Math.min(w.end, maxEnd)
    if (wEnd - wStart < durationMs) continue

    // Intervalles interdits (obstacle elargi de la marge du candidat devant, de la sienne derriere)
    const blocked = []
    for (const o of obstacles) {
      const bStart = o.start - candMarginMs
      const bEnd = o.end + marginMs(o.activity, tier, cfg)
      if (bEnd <= wStart || bStart >= wEnd) continue
      blocked.push({ start: bStart, end: bEnd, o })
    }
    blocked.sort((x, y) => x.start - y.start)

    let cursor = wStart
    let prev = null
    const pushGap = (gs, ge, next) => {
      const aligned = roundUpToStep(gs)
      if (aligned + durationMs <= ge) {
        gaps.push({ start: aligned, end: ge, window: w, before: prev, after: next })
      }
    }
    for (const b of blocked) {
      if (b.start > cursor) pushGap(cursor, Math.min(b.start, wEnd), b.o)
      if (b.end > cursor) {
        cursor = b.end
        prev = b.o
      }
      if (cursor >= wEnd) break
    }
    if (cursor < wEnd) pushGap(cursor, wEnd, null)
  }
  return gaps
}

// ---------- Priorite ----------
// P3 doit fournir priorityScore (0 a 100). Tant qu'il renvoie 0 (version de depart),
// on utilise une estimation locale basee sur la priorite et l'echeance.
export function fallbackPriority(activity, now = Date.now()) {
  const base = { basse: 30, moyenne: 55, haute: 80 }[activity?.priority] ?? 50
  let urgency = 0
  const deadline = toMs(activity?.deadline)
  if (!Number.isNaN(deadline)) {
    const hours = (deadline - now) / HOUR
    if (hours <= 24) urgency = 20
    else if (hours <= 72) urgency = 14
    else if (hours <= 168) urgency = 8
    else urgency = 2
  }
  const postponed = Math.min((Number(activity?.postponedCount) || 0) * 3, 9)
  return Math.max(0, Math.min(100, base + urgency + postponed))
}

export function getPriorityScore(activity, now = Date.now(), priorityFn = priorityScore) {
  let value = NaN
  try {
    value = Number(priorityFn(activity, new Date(now)))
  } catch {
    value = NaN
  }
  if (Number.isFinite(value) && value > 0) return Math.min(100, value)
  return fallbackPriority(activity, now)
}

// ---------- Placement de taches flexibles ----------
// Place `tasks` (flexibles) une par une, au plus tot, dans les fenetres disponibles.
// Pour chaque tache on essaie d'abord pauses + marges completes (tier 0), puis pauses seules, puis rien.
// Renvoie { placed, unplaced, obstacles } ; obstacles contient aussi les taches posees.
export function placeTasks(tasks, obstacles, cfg, { now, from = now, horizonMs, priorityFn } = {}) {
  const placed = []
  const unplaced = []
  const pool = [...obstacles]
  const longest = Math.max(0, cfg.endMin - cfg.startMin) * MIN

  for (const task of tasks) {
    const durationMs = Number(task.durationMin) * MIN
    const deadline = toMs(task.deadline)
    const hasDeadline = !Number.isNaN(deadline)
    const limit = Math.min(hasDeadline ? deadline : Infinity, now + horizonMs)

    if (!(durationMs > 0)) {
      unplaced.push({ task, reason: 'invalid_duration' })
      continue
    }
    if (cfg.days.size === 0) {
      unplaced.push({ task, reason: 'no_availability' })
      continue
    }
    if (durationMs > longest) {
      unplaced.push({ task, reason: 'too_long' })
      continue
    }
    if (hasDeadline && deadline <= now) {
      unplaced.push({ task, reason: 'overdue' })
      continue
    }

    let found = null
    // Pauses respectees en priorite (tier 0 -> 2) ; pour chaque niveau on cherche d'abord
    // a partir de `from` (proche de la position d'origine), puis depuis maintenant.
    const starts = from > now ? [from, now] : [now]
    search: for (const tier of TIERS) {
      for (const searchFrom of starts) {
        const windows = availabilityWindows(cfg, searchFrom, limit)
        const gaps = findGaps({
          windows,
          obstacles: pool,
          cfg,
          tier,
          durationMs,
          candMarginMs: marginMs(task, tier, cfg),
          minStart: roundUpToStep(searchFrom),
          maxEnd: limit,
        })
        if (gaps.length > 0) {
          found = { start: gaps[0].start, tier }
          break search
        }
      }
    }

    if (!found) {
      unplaced.push({ task, reason: hasDeadline && deadline - now < 7 * 24 * HOUR ? 'no_slot_before_deadline' : 'no_slot' })
      continue
    }
    const entry = {
      task,
      start: found.start,
      end: found.start + durationMs,
      tier: found.tier,
      score: getPriorityScore(task, now, priorityFn),
    }
    placed.push(entry)
    pool.push({
      id: task.id,
      activity: { ...task, start: toLocalISO(entry.start) },
      fixed: false,
      start: entry.start,
      end: entry.end,
    })
  }
  return { placed, unplaced, obstacles: pool }
}

export const REASON_MESSAGES = {
  invalid_duration: 'La durée de la tâche est invalide.',
  no_availability: 'Aucun jour de disponibilité n’est défini dans les paramètres.',
  too_long: 'La tâche est plus longue que votre plage de disponibilité quotidienne.',
  overdue: 'L’échéance est déjà dépassée.',
  no_slot_before_deadline: 'Aucun créneau libre avant l’échéance.',
  no_slot: 'Aucun créneau libre dans la période étudiée.',
  fixed_conflict: 'Une activité fixe occupe ce créneau.',
}
