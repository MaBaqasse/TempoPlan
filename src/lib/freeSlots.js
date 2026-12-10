// P4 : recherche de creneaux libres.
//
// findFreeSlots(activities, settings, duration, deadline, options) -> liste de creneaux tries par pertinence.
// findFreeIntervals(activities, settings, options) -> periodes libres brutes (sans duree demandee).
//
// Un creneau respecte : les jours et heures de disponibilite, les activites fixes ET flexibles deja placees
// (aucun chevauchement), la pause apres chaque activite, la duree demandee et l'echeance eventuelle.
// La pertinence (0 a 100) combine : proximite, marge avant l'echeance, creneau "collant" a une autre activite
// (moins de trous), heure ronde, moment de la journee adapte a la categorie. Au plus 2 propositions par jour
// tant que d'autres jours sont disponibles, pour proposer des choix varies.
import {
  HOUR,
  MIN,
  STEP_MIN,
  availabilityWindows,
  buildObstacles,
  dayKey,
  findGaps,
  marginMs,
  normalizeSettings,
  roundUpToStep,
  toLocalISO,
  toMs,
} from '@/lib/planningCore'

const DEFAULT_HORIZON_DAYS = 14

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v))

const hm = (ms) => {
  const d = new Date(ms)
  return `${d.getHours()} h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`
}

// Heures preferees par categorie (debut, fin en heures) : indication de pertinence, jamais une contrainte.
const PREFERRED_HOURS = {
  revision: [9, 17],
  projet: [9, 17],
  cours: [8, 18],
  reunion: [9, 17],
  personnel: [12, 20],
  loisir: [16, 22],
}

function preparation({ activities, settings, options }) {
  const now = roundUpToStep(toMs(options.now ?? new Date()))
  const cfg = normalizeSettings(settings)
  const earliest = Math.max(now, options.from != null ? toMs(options.from) : now)
  const hasDeadline = options.deadline != null && !Number.isNaN(toMs(options.deadline))
  const deadlineMs = hasDeadline ? toMs(options.deadline) : null
  const horizonMs = (options.horizonDays ?? DEFAULT_HORIZON_DAYS) * 24 * HOUR
  const until = Math.min(deadlineMs ?? Infinity, earliest + horizonMs)
  const obstacles = buildObstacles(activities, { fromMs: earliest, toMs: until, ignoreIds: options.ignoreIds })
  return { now, cfg, earliest, until, obstacles, deadlineMs }
}

/**
 * Periodes libres (sans tenir compte d'une duree) dans les disponibilites.
 * @returns {Array<{ start: string, end: string, startMs: number, endMs: number, durationMin: number }>}
 */
export function findFreeIntervals(activities, settings, options = {}) {
  const { cfg, earliest, until, obstacles } = preparation({ activities, settings, options })
  const windows = availabilityWindows(cfg, earliest, until)
  const out = []
  for (const w of windows) {
    let cursor = w.start
    for (const o of obstacles) {
      const oStart = o.start
      const oEnd = o.end + marginMs(o.activity, 1, cfg) // pause apres l'activite
      if (oEnd <= cursor || oStart >= w.end) continue
      if (oStart > cursor) out.push([cursor, Math.min(oStart, w.end)])
      cursor = Math.max(cursor, oEnd)
      if (cursor >= w.end) break
    }
    if (cursor < w.end) out.push([cursor, w.end])
  }
  const minMs = (Number(options.minDurationMin) || STEP_MIN) * MIN
  return out
    .map(([s, e]) => [roundUpToStep(s), e])
    .filter(([s, e]) => e - s >= minMs)
    .map(([s, e]) => ({ start: toLocalISO(s), end: toLocalISO(e), startMs: s, endMs: e, durationMin: Math.round((e - s) / MIN) }))
}

function describeNeighbours(gap, startMs, endMs) {
  const parts = []
  const before = gap.before && Math.abs(startMs - (gap.before.end)) <= 60 * MIN ? gap.before : null
  const after = gap.after && Math.abs(gap.after.start - endMs) <= 60 * MIN ? gap.after : null
  if (before) parts.push(`après « ${before.activity.title} »`)
  if (after) parts.push(`avant « ${after.activity.title} »`)
  return parts.join(' et ')
}

function candidatesOfGap(gap, durationMs) {
  const set = new Map()
  const add = (s) => {
    const aligned = roundUpToStep(s)
    if (aligned >= gap.start && aligned + durationMs <= gap.end) set.set(aligned, true)
  }
  add(gap.start) // au plus tot dans le trou
  add(gap.end - durationMs - ((gap.end - durationMs) % (STEP_MIN * MIN))) // au plus tard
  // heures rondes (:00 puis :30) a l'interieur du trou
  const first = Math.ceil(gap.start / (30 * MIN)) * 30 * MIN
  for (let t = first; t + durationMs <= gap.end; t += 30 * MIN) add(t)
  return [...set.keys()]
}

function scoreCandidate({ startMs, endMs, gap, durationMs, now, deadlineMs, category, tier }) {
  let score = 50
  const reasons = []

  // Proximite : plus c'est proche, mieux c'est (decroissance sur 7 jours)
  const days = (startMs - now) / (24 * HOUR)
  score += clamp(20 - days * 3, -10, 20)

  // Echeance : marge avant la date limite, sans etre a la derniere minute
  if (deadlineMs != null) {
    const slackH = (deadlineMs - endMs) / HOUR
    if (slackH >= 24) {
      score += 10
      reasons.push(`${Math.floor(slackH / 24)} jour${slackH >= 48 ? 's' : ''} avant l’échéance`)
    } else if (slackH >= 3) {
      score += 4
      reasons.push('Termine avant l’échéance')
    } else {
      score -= 8
      reasons.push('Juste avant l’échéance')
    }
  }

  // Collant a une activite voisine : evite les petits trous inutilisables
  const leftover = gap.end - gap.start - durationMs
  const touchesStart = startMs - gap.start < 15 * MIN
  const touchesEnd = gap.end - endMs < 15 * MIN
  if (leftover < 45 * MIN) {
    score += 8
  } else if (touchesStart || touchesEnd) {
    score += 5
  }
  const near = describeNeighbours(gap, startMs, endMs)
  if (near) reasons.unshift(`Libre ${near}`)

  // Heure ronde
  if (startMs % (30 * MIN) === 0) score += 4
  else score -= 2

  // Moment de la journee
  const pref = PREFERRED_HOURS[category]
  if (pref) {
    const d = new Date(startMs)
    const h = d.getHours() + d.getMinutes() / 60
    const eh = new Date(endMs).getHours() + new Date(endMs).getMinutes() / 60
    if (h >= pref[0] && eh <= pref[1]) {
      score += 4
      if (h < 12) reasons.push('Créneau du matin')
      else if (h < 18) reasons.push('Créneau de l’après-midi')
    } else {
      score -= 4
    }
  }

  if (tier > 0) {
    score -= tier === 1 ? 8 : 16
    reasons.push(tier === 1 ? 'Marge de sécurité réduite' : 'Aucune pause autour')
  }
  if (reasons.length === 0) reasons.push('Créneau libre dans vos disponibilités')
  return { score: Math.round(clamp(score)), reasons }
}

/**
 * Propose plusieurs creneaux pour une nouvelle tache.
 * @param {Array} activities Activites actuelles (fixes + flexibles placees).
 * @param {object} settings Parametres de l'utilisateur.
 * @param {number} duration Duree demandee en minutes.
 * @param {string|Date|null} [deadline] Le creneau doit se terminer avant cette date.
 * @param {object} [options] now, from, maxResults (6), horizonDays (14), category, ignoreIds, perDay (2)
 * @returns {Array<{ start, end, startMs, endMs, durationMin, score, reasons, reason, margin, date, label }>}
 */
export function findFreeSlots(activities, settings, duration, deadline = null, options = {}) {
  const durationMin = Number(duration)
  if (!(durationMin > 0)) return []
  const durationMs = durationMin * MIN
  const maxResults = options.maxResults ?? 6
  const perDay = options.perDay ?? 2

  const prep = preparation({ activities, settings, options: { ...options, deadline } })
  const { now, cfg, earliest, until, obstacles, deadlineMs } = prep
  if (cfg.days.size === 0 || until <= earliest) return []

  const windows = availabilityWindows(cfg, earliest, until)
  const found = new Map() // startMs -> meilleur candidat
  // Niveaux : pauses + marge, puis pause seule, puis rien. On ne descend que s'il manque de choix.
  for (const tier of [0, 1, 2]) {
    const marginFree = marginMs({ type: 'flexible', durationMin }, tier, cfg)
    const gaps = findGaps({
      windows,
      obstacles,
      cfg,
      tier,
      durationMs,
      candMarginMs: marginFree,
      minStart: roundUpToStep(earliest),
      maxEnd: until,
    })
    for (const gap of gaps) {
      for (const startMs of candidatesOfGap(gap, durationMs)) {
        if (found.has(startMs)) continue
        const endMs = startMs + durationMs
        const { score, reasons } = scoreCandidate({ startMs, endMs, gap, durationMs, now, deadlineMs, category: options.category, tier })
        found.set(startMs, { startMs, endMs, score, reasons, tier })
      }
    }
    if (found.size >= maxResults * 2) break
  }

  const sorted = [...found.values()].sort((a, b) => b.score - a.score || a.startMs - b.startMs)

  // Diversite : au plus `perDay` propositions par jour, puis on complete si besoin
  const picked = []
  const perDayCount = new Map()
  for (const c of sorted) {
    const key = dayKey(c.startMs)
    if ((perDayCount.get(key) ?? 0) >= perDay) continue
    // evite deux propositions qui se chevauchent entre elles
    if (picked.some((p) => c.startMs < p.endMs && p.startMs < c.endMs)) continue
    picked.push(c)
    perDayCount.set(key, (perDayCount.get(key) ?? 0) + 1)
    if (picked.length >= maxResults) break
  }
  if (picked.length < maxResults) {
    for (const c of sorted) {
      if (picked.length >= maxResults) break
      if (picked.includes(c)) continue
      if (picked.some((p) => c.startMs < p.endMs && p.startMs < c.endMs)) continue
      picked.push(c)
    }
  }

  return picked
    .sort((a, b) => b.score - a.score || a.startMs - b.startMs)
    .map((c) => ({
      start: toLocalISO(c.startMs),
      end: toLocalISO(c.endMs),
      startMs: c.startMs,
      endMs: c.endMs,
      durationMin,
      score: c.score,
      reasons: c.reasons,
      reason: c.reasons.join(' · '),
      margin: ['full', 'reduced', 'none'][c.tier],
      date: dayKey(c.startMs),
      label: `${hm(c.startMs)} – ${hm(c.endMs)}`,
    }))
}

// Format simple pour l'assistant (P5) : [{ start, reason }] avec au plus `max` creneaux.
export function suggestSlotsForTask(task, activities, settings, now = new Date(), max = 3) {
  const slots = findFreeSlots(activities, settings, task.durationMin, task.deadline ?? null, {
    now,
    maxResults: max,
    category: task.category,
    ignoreIds: task.id ? [task.id] : [],
  })
  return slots.map((s) => ({ start: s.start, reason: s.reason }))
}
