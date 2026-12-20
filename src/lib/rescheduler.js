// P4 : reorganisation apres imprevu (sans jamais deplacer les activites FIXES).
//
// reschedule(schedule, incident, settings, options) renvoie une PROPOSITION (rien n'est ecrit) :
//   { ok, incident, schedule, changes, unplaced, fixedConflicts, summary, message }
// L'interface de validation (P5 : RescheduleModal / ChangesPreview) affiche `changes` et `unplaced`,
// puis appelle planningService.applyChanges() si l'utilisateur accepte.
//
// Imprevus geres (incident.type) :
//   'cancelled' : { activityId }                                 activite annulee
//   'postponed' : { activityId, newStart? }                      activite reportee (sans newStart : replacee au plus pres)
//   'overrun'   : { activityId, extraMinutes | newDurationMin }  activite qui depasse sa duree
//   'blocked'   : { start, end | durationMin, title? }           creneau bloque par un imprevu
import {
  HOUR,
  MIN,
  buildObstacles,
  getPriorityScore,
  intervalOf,
  isActive,
  isFixed,
  normalizeSettings,
  placeTasks,
  roundUpToStep,
  toLocalISO,
  toMs,
  REASON_MESSAGES,
} from '@/lib/planningCore'

const fail = (message, incident) => ({
  ok: false,
  incident,
  schedule: [],
  changes: [],
  unplaced: [],
  fixedConflicts: [],
  summary: { moved: 0, unplaced: 0, cancelled: 0, resized: 0, unchanged: 0, fixedConflicts: 0 },
  message,
})

const overlaps = (a, b) => a.start < b.end && b.start < a.end

export function reschedule(schedule, incident, settings, options = {}) {
  const now = roundUpToStep(toMs(options.now ?? new Date()))
  const horizonMs = (options.horizonDays ?? 60) * 24 * HOUR
  const cfg = normalizeSettings(settings)
  const list = (Array.isArray(schedule) ? schedule : []).map((a) => ({ ...a }))
  if (!incident || !incident.type) return fail('Imprévu non reconnu.', incident)

  const byId = new Map(list.map((a) => [a.id, a]))
  const target = incident.activityId ? byId.get(incident.activityId) : null
  if (incident.type !== 'blocked' && !target) return fail('Activité introuvable.', incident)

  const changes = []
  const extraTasks = [] // flexibles a replacer en plus des activites touchees
  const pinned = new Set() // ids qui ne doivent pas etre deplaces par cet imprevu
  let zone = null // intervalle perturbe { start, end } (ms)
  const original = new Map(
    list.map((a) => [
      a.id,
      { start: a.start ?? null, durationMin: a.durationMin, status: a.status },
    ])
  )

  switch (incident.type) {
    case 'cancelled': {
      target.status = 'annulee'
      changes.push({ id: target.id, kind: 'cancelled' })
      // Le temps libere peut accueillir des flexibles encore non placees.
      for (const a of list) {
        if (isActive(a) && !isFixed(a) && !a.start && a.id !== target.id) extraTasks.push(a)
      }
      break
    }
    case 'postponed': {
      const newStart = incident.newStart ? toMs(incident.newStart) : null
      if (incident.newStart && Number.isNaN(newStart))
        return fail('Nouvelle date invalide.', incident)
      if (isFixed(target) && !newStart)
        return fail('Indiquez la nouvelle date de cette activité fixe.', incident)
      if (newStart) {
        if (newStart < now) return fail('La nouvelle date est déjà passée.', incident)
        target.start = toLocalISO(newStart)
        target.postponedCount = (Number(target.postponedCount) || 0) + 1
        pinned.add(target.id)
        const iv = intervalOf(target)
        zone = iv && { start: iv.start, end: iv.end }
      } else {
        target.postponedCount = (Number(target.postponedCount) || 0) + 1
        target.start = null
        extraTasks.push(target)
      }
      break
    }
    case 'overrun': {
      const before = Number(target.durationMin)
      const next =
        incident.newDurationMin != null
          ? Number(incident.newDurationMin)
          : before + Number(incident.extraMinutes)
      if (!(next > 0) || Number.isNaN(next)) return fail('Durée invalide.', incident)
      target.durationMin = next
      pinned.add(target.id)
      const iv = intervalOf(target)
      if (!iv) return fail('Cette activité n’est pas encore placée.', incident)
      zone = { start: iv.start, end: iv.end }
      break
    }
    case 'blocked': {
      const start = toMs(incident.start)
      const end = incident.end ? toMs(incident.end) : start + Number(incident.durationMin) * MIN
      if (Number.isNaN(start) || Number.isNaN(end) || end <= start)
        return fail('Créneau bloqué invalide.', incident)
      zone = { start, end }
      break
    }
    default:
      return fail('Type d’imprévu non géré.', incident)
  }

  // Activites touchees : flexibles non epinglees qui chevauchent la zone (pause apres comprise).
  const pause = cfg.breakMin * MIN
  const affected = new Map()
  if (zone) {
    const widened = { start: zone.start, end: zone.end + pause }
    for (const a of list) {
      if (!isActive(a) || isFixed(a) || pinned.has(a.id) || a.id === target?.id) continue
      const iv = intervalOf(a)
      if (!iv || iv.end <= now) continue
      if (a.status === 'en_cours' && iv.start <= now) continue
      if (overlaps(iv, widened)) affected.set(a.id, a)
    }
  }
  for (const t of extraTasks) affected.set(t.id, t)

  // Conflits avec des activites fixes : elles ne bougent pas, on les signale.
  const fixedConflicts = []
  if (zone) {
    for (const a of list) {
      if (!isActive(a) || !isFixed(a) || a.id === target?.id) continue
      const iv = intervalOf(a)
      if (iv && overlaps(iv, zone))
        fixedConflicts.push({ fixedId: a.id, title: a.title, with: target?.id ?? 'blocked' })
    }
  }

  // Obstacles = tout sauf les taches a replacer ; le bloc imprevu en fait partie.
  const ignore = [...affected.keys()]
  const obstacles = buildObstacles(list, { fromMs: now, toMs: now + horizonMs, ignoreIds: ignore })
  if (incident.type === 'blocked') {
    obstacles.push({
      id: '__blocked__',
      start: zone.start,
      end: zone.end,
      fixed: true,
      activity: {
        type: 'fixe',
        title: incident.title || 'Imprévu',
        durationMin: (zone.end - zone.start) / MIN,
      },
    })
  }

  // Ordre : priorite decroissante puis echeance la plus proche
  const ordered = [...affected.values()]
    .map((t) => ({
      t,
      score: getPriorityScore(t, now, options.priorityFn),
      dl: Number.isNaN(toMs(t.deadline)) ? Infinity : toMs(t.deadline),
    }))
    .sort((a, b) => b.score - a.score || a.dl - b.dl)
    .map((x) => x.t)

  // Chaque tache est cherchee d'abord apres sa position d'origine, puis depuis maintenant.
  const placedEntries = []
  const unplacedEntries = []
  let pool = obstacles
  for (const task of ordered) {
    const prev = toMs(original.get(task.id)?.start)
    const from = Number.isNaN(prev) ? now : Math.max(now, zone ? Math.min(prev, zone.end) : prev)
    const res = placeTasks([task], pool, cfg, {
      now,
      from,
      horizonMs,
      priorityFn: options.priorityFn,
    })
    pool = res.obstacles
    placedEntries.push(...res.placed)
    unplacedEntries.push(...res.unplaced)
  }

  // Planning reorganise
  const placedMap = new Map(placedEntries.map((p) => [p.task.id, p]))
  const unplacedMap = new Map(unplacedEntries.map((u) => [u.task.id, u]))
  const newSchedule = list.map((a) => {
    const p = placedMap.get(a.id)
    if (p) return { ...a, start: toLocalISO(p.start) }
    if (unplacedMap.has(a.id)) return { ...a, start: null }
    return a
  })

  // Apercu des modifications
  for (const a of newSchedule) {
    if (a.id === target?.id && incident.type === 'postponed' && incident.newStart) {
      changes.push({ id: a.id, kind: 'postponed' })
    }
    if (a.id === target?.id && incident.type === 'overrun')
      changes.push({ id: a.id, kind: 'resized' })
  }
  const detail = []
  for (const c of changes) {
    const a = newSchedule.find((x) => x.id === c.id)
    const o = original.get(c.id)
    detail.push({
      ...c,
      title: a.title,
      before: { start: o.start, durationMin: o.durationMin, status: o.status },
      after: { start: a.start ?? null, durationMin: a.durationMin, status: a.status },
      reason: {
        cancelled: 'Activité annulée.',
        postponed: 'Activité reportée.',
        resized: 'Durée prolongée.',
      }[c.kind],
      patch:
        c.kind === 'cancelled'
          ? { status: 'annulee' }
          : c.kind === 'postponed'
            ? { start: a.start, postponedCount: a.postponedCount }
            : { durationMin: a.durationMin },
    })
  }
  for (const p of placedEntries) {
    const o = original.get(p.task.id)
    const startISO = toLocalISO(p.start)
    if (o?.start === startISO) continue
    detail.push({
      id: p.task.id,
      kind: o?.start ? 'moved' : 'placed',
      title: p.task.title,
      before: { start: o?.start ?? null, durationMin: p.task.durationMin },
      after: { start: startISO, durationMin: p.task.durationMin },
      reason:
        p.tier === 0
          ? 'Replacée au plus près, pauses respectées.'
          : 'Replacée avec des pauses réduites.',
      margin: ['full', 'reduced', 'none'][p.tier],
      patch: { start: startISO },
    })
  }
  const unplaced = unplacedEntries.map((u) => ({
    id: u.task.id,
    title: u.task.title,
    activity: u.task,
    reason: u.reason,
    message: REASON_MESSAGES[u.reason] ?? REASON_MESSAGES.no_slot,
  }))
  for (const u of unplaced) {
    const o = original.get(u.id)
    if (o?.start) {
      detail.push({
        id: u.id,
        kind: 'unplaced',
        title: u.title,
        before: { start: o.start, durationMin: o.durationMin },
        after: { start: null, durationMin: o.durationMin },
        reason: u.message,
        patch: { start: null },
      })
    }
  }

  const count = (k) => detail.filter((d) => d.kind === k).length
  const summary = {
    moved: count('moved') + count('placed'),
    unplaced: unplaced.length,
    cancelled: count('cancelled'),
    resized: count('resized'),
    postponed: count('postponed'),
    unchanged: newSchedule.filter(
      (a) => isActive(a) && a.start && !detail.some((d) => d.id === a.id)
    ).length,
    fixedConflicts: fixedConflicts.length,
  }
  const message = unplaced.length
    ? `${summary.moved} activité(s) replacée(s), ${unplaced.length} impossible(s) à replacer.`
    : detail.length && summary.moved === 0
      ? 'Aucune autre activité n’a besoin d’être déplacée.'
      : detail.length
        ? `${summary.moved} activité(s) replacée(s), les activités fixes sont intactes.`
        : 'Aucune activité n’est affectée.'

  return {
    ok: true,
    incident,
    schedule: newSchedule,
    changes: detail,
    unplaced,
    fixedConflicts,
    summary,
    message,
  }
}
