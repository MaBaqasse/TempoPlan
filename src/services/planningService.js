// P4 : pont entre le moteur de planification (lib/) et le reste de l'application.
// Ne stocke rien lui-meme : il LIT via activitiesService / settingsService et ECRIT uniquement
// via activitiesService.updateActivity (donc validation, conflits et localStorage de P2 inchanges).
import { listActivities, updateActivity } from '@/services/activitiesService'
import { getSettings } from '@/services/settingsService'
import { findFreeSlots } from '@/lib/freeSlots'
import { generateSchedule } from '@/lib/scheduler'
import { reschedule } from '@/lib/rescheduler'

// Propositions de creneaux pour une nouvelle tache { durationMin, deadline?, category? }.
export function getFreeSlotsForTask(task, options = {}) {
  return findFreeSlots(listActivities(), getSettings(), task.durationMin, task.deadline ?? null, {
    category: task.category,
    ...options,
  })
}

// Apercu du planning genere (rien n'est enregistre).
export function previewGeneratedSchedule(options = {}) {
  return generateSchedule(listActivities(), getSettings(), options)
}

// Enregistre les placements d'un apercu ; renvoie { ok, applied, failed }.
export function applyPlacements(placements) {
  const failed = []
  let applied = 0
  for (const p of placements) {
    const res = updateActivity(p.id, { start: p.start })
    if (res.ok) applied++
    else failed.push({ id: p.id, errors: res.errors })
  }
  return { ok: failed.length === 0, applied, failed }
}

// Apercu d'une reorganisation apres imprevu (rien n'est enregistre).
export function previewReschedule(incident, options = {}) {
  return reschedule(listActivities(), incident, getSettings(), options)
}

// Applique les `changes` d'une proposition validee par l'utilisateur (RescheduleModal de P5).
export function applyChanges(changes) {
  const failed = []
  let applied = 0
  for (const c of changes) {
    const res = updateActivity(c.id, c.patch ?? {})
    if (res.ok) applied++
    else failed.push({ id: c.id, errors: res.errors })
  }
  return { ok: failed.length === 0, applied, failed }
}
