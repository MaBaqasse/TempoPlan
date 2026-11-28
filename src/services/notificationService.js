// P1 : notifications enregistrées dans le navigateur (liste dans KEYS.notifications).
//   { id, userId, type: 'rappel' | 'echeance' | 'retard' | 'conflit', message, relatedId, key, read, createdAt }
// « key » identifie la situation (ex. retard:<id activité>:<échéance>) pour ne notifier qu’une fois.
import { KEYS, read, write, getSession } from '@/services/storage'
import { getSettings } from '@/services/settingsService'
import { listActivities } from '@/services/activitiesService'
import { computeNotificationCandidates } from '@/lib/notificationRules'

const NOTIFICATIONS_KEY = KEYS.notifications ?? 'tempoplan.notifications'
const MAX_PER_USER = 200

function pad(n) {
  return String(n).padStart(2, '0')
}
// Date locale « YYYY-MM-DDTHH:mm » (règle R5)
function localString(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}
function currentUserId() {
  return getSession()?.userId ?? null
}
function allNotifications() {
  const list = read(NOTIFICATIONS_KEY, [])
  return Array.isArray(list) ? list : []
}

// Notifications de l’utilisateur, les plus récentes en premier
export function listNotifications(userId = currentUserId()) {
  if (!userId) return []
  return allNotifications()
    .map((n, index) => ({ n, index }))
    .filter(({ n }) => n.userId === userId)
    .sort((a, b) => String(b.n.createdAt).localeCompare(String(a.n.createdAt)) || b.index - a.index)
    .map(({ n }) => n)
}

export function unreadCount(userId = currentUserId()) {
  return listNotifications(userId).filter((n) => !n.read).length
}

// Examine les activités de l’utilisateur et crée les notifications manquantes.
// Renvoie la liste des notifications créées à l’instant (pour les alertes du navigateur).
export function syncNotifications(now = new Date()) {
  const userId = currentUserId()
  if (!userId) return []

  const candidates = computeNotificationCandidates(listActivities(userId), getSettings(userId), now)
  const existing = allNotifications()
  const known = new Set(existing.filter((n) => n.userId === userId).map((n) => n.key))

  const created = candidates
    .filter((c) => !known.has(c.key))
    .map((c) => ({
      id: newId(),
      userId,
      type: c.type,
      message: c.message,
      relatedId: c.relatedId ?? null,
      key: c.key,
      read: false,
      createdAt: localString(now),
    }))
  if (created.length === 0) return []

  // On garde au plus MAX_PER_USER notifications par utilisateur (les plus anciennes disparaissent)
  const merged = [...existing, ...created]
  const mine = merged.filter((n) => n.userId === userId)
  const excess = new Set(mine.slice(0, Math.max(0, mine.length - MAX_PER_USER)).map((n) => n.id))
  write(NOTIFICATIONS_KEY, merged.filter((n) => !excess.has(n.id)))
  return created
}

export function markAsRead(id) {
  write(NOTIFICATIONS_KEY, allNotifications().map((n) => (n.id === id ? { ...n, read: true } : n)))
}

export function markAllAsRead(userId = currentUserId()) {
  if (!userId) return
  write(NOTIFICATIONS_KEY, allNotifications().map((n) => (n.userId === userId ? { ...n, read: true } : n)))
}
