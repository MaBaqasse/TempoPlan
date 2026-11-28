// P1 : règles qui décident quelles notifications créer (logique pure, sans React ni stockage).
// Types : rappel (une activité commence bientôt), echeance (date limite dans les 24 h),
//         retard (échéance dépassée), conflit (deux activités à venir se chevauchent).
// Réglages utilisés (settings.notifications) : reminderMinutesBefore, deadlines, overdue, conflicts.
import { isOverdue } from '@/lib/dashboardStats'
import { detectConflicts } from '@/lib/conflicts'

export const DEADLINE_WINDOW_MIN = 24 * 60 // « échéance proche » = dans les 24 prochaines heures
const INACTIVE = ['terminee', 'annulee']

function toDate(value) {
  if (!value) return null
  const d = new Date(value) // "YYYY-MM-DDTHH:mm" = heure locale
  return Number.isNaN(d.getTime()) ? null : d
}

// Ex. : « ven. 27 nov. à 18:00 »
export function formatMoment(value) {
  const d = toDate(value)
  if (!d) return ''
  const date = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return date + ' à ' + time
}

// Ex. : « il y a 5 min », « hier »
export function timeAgo(createdAt, now = new Date()) {
  const d = toDate(createdAt)
  if (!d) return ''
  const minutes = Math.floor((now.getTime() - d.getTime()) / 60000)
  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return 'il y a ' + minutes + ' min'
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return 'il y a ' + hours + ' h'
  const days = Math.floor(hours / 24)
  if (days === 1) return 'hier'
  if (days < 7) return 'il y a ' + days + ' j'
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

// Renvoie la liste des notifications « candidates ». Chacune a une clé unique (key) :
// une notification n’est créée qu’une seule fois par clé.
export function computeNotificationCandidates(activities, settings, now = new Date()) {
  const prefs = settings.notifications
  const nowMs = now.getTime()
  const active = activities.filter((a) => !INACTIVE.includes(a.status))
  const out = []

  for (const a of active) {
    const start = toDate(a.start)
    if (prefs.deadlines && start) {
      const diff = start.getTime() - nowMs
      if (diff > 0 && diff <= prefs.reminderMinutesBefore * 60000) {
        out.push({
          type: 'rappel',
          key: 'rappel:' + a.id + ':' + a.start,
          relatedId: a.id,
          message: 'Rappel : « ' + a.title + ' » commence le ' + formatMoment(a.start) + '.',
        })
      }
    }

    const deadline = toDate(a.deadline)
    if (prefs.deadlines && deadline) {
      const diff = deadline.getTime() - nowMs
      if (diff > 0 && diff <= DEADLINE_WINDOW_MIN * 60000) {
        out.push({
          type: 'echeance',
          key: 'echeance:' + a.id + ':' + a.deadline,
          relatedId: a.id,
          message: 'Échéance proche : « ' + a.title + ' » est à rendre le ' + formatMoment(a.deadline) + '.',
        })
      }
    }

    if (prefs.overdue && isOverdue(a, now)) {
      out.push({
        type: 'retard',
        key: 'retard:' + a.id + ':' + a.deadline,
        relatedId: a.id,
        message: 'En retard : « ' + a.title + ' » (échéance : ' + formatMoment(a.deadline) + ').',
      })
    }
  }

  if (prefs.conflicts) {
    // Seules les activités à venir ou en cours comptent (pas les conflits du passé)
    const upcoming = active.filter((a) => {
      const start = toDate(a.start)
      return start && start.getTime() + (a.durationMin || 0) * 60000 > nowMs
    })
    const byId = new Map(upcoming.map((a) => [a.id, a]))
    for (const { idA, idB } of detectConflicts(upcoming)) {
      const first = byId.get(idA)
      const second = byId.get(idB)
      if (!first || !second) continue
      out.push({
        type: 'conflit',
        key: 'conflit:' + [idA, idB].sort().join(':'),
        relatedId: idA,
        message: 'Conflit d’horaires : « ' + first.title + ' » et « ' + second.title + ' » se chevauchent.',
      })
    }
  }

  return out
}
