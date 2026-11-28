// P1 : cloche de la barre du haut : badge des notifications non lues + panneau (Toutes / Non lues)
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellRing, CalendarX, Check, Clock, Hourglass } from 'lucide-react'
import Tabs, { TabPanel } from '@/components/ui/Tabs'
import { timeAgo } from '@/lib/notificationRules'
import { useNotificationStore } from '@/store/notificationStore'

// Le rouge est réservé aux retards et aux conflits
const TYPES = {
  rappel: { icon: BellRing, tone: 'bg-primary-100 text-primary-600', link: '/app/planning' },
  echeance: { icon: Hourglass, tone: 'bg-primary-100 text-primary-600', link: '/app/activities' },
  retard: { icon: Clock, tone: 'bg-danger/10 text-danger', link: '/app/activities' },
  conflit: { icon: CalendarX, tone: 'bg-danger/10 text-danger', link: '/app/planning' },
}

export default function NotificationBell() {
  const items = useNotificationStore((s) => s.items)
  const markAsRead = useNotificationStore((s) => s.markAsRead)
  const markAllAsRead = useNotificationStore((s) => s.markAllAsRead)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('all')
  const ref = useRef(null)

  const unread = items.filter((n) => !n.read)
  const shown = (tab === 'unread' ? unread : items).slice(0, 30)

  // Ferme le panneau en cliquant à l’extérieur ou avec Échap
  useEffect(() => {
    if (!open) return
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function openItem(n) {
    markAsRead(n.id)
    setOpen(false)
    navigate(TYPES[n.type]?.link ?? '/app')
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          unread.length > 0 ? 'Notifications, ' + unread.length + ' non lue(s)' : 'Notifications'
        }
        className="relative rounded-full p-2 text-slate-600 transition-colors hover:bg-primary-50 hover:text-primary-600"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread.length > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-semibold text-white"
          >
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      <div
        role="dialog"
        aria-label="Notifications"
        className={
          'fixed inset-x-4 top-16 z-50 rounded-xl border border-primary-100 bg-white shadow-xl shadow-primary-950/10 transition-all duration-150 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96 ' +
          (open ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0')
        }
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <h2 className="text-base font-semibold text-ink">Notifications</h2>
          <button
            type="button"
            onClick={markAllAsRead}
            disabled={unread.length === 0}
            className="text-sm font-medium text-primary-600 hover:text-primary-700 disabled:cursor-default disabled:text-slate-400"
          >
            Tout marquer comme lu
          </button>
        </div>

        <div className="px-4 pt-3">
          <Tabs
            idPrefix="notifs"
            ariaLabel="Filtrer les notifications"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'all', label: 'Toutes', count: items.length },
              { id: 'unread', label: 'Non lues', count: unread.length },
            ]}
          />
        </div>

        <TabPanel
          idPrefix="notifs"
          value={tab}
          className="mt-3 max-h-96 overflow-y-auto rounded-t-none border-t border-primary-100"
        >
          {shown.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-success/15 text-green-700">
                <Check className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 font-medium text-ink">Vous êtes à jour.</p>
              <p className="mt-1 text-sm text-muted">
                {tab === 'unread'
                  ? 'Aucune notification non lue.'
                  : 'Les rappels, échéances, retards et conflits apparaîtront ici.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-primary-100">
              {shown.map((n) => {
                const type = TYPES[n.type] ?? TYPES.rappel
                const Icon = type.icon
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className={
                        'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-primary-50 ' +
                        (n.read ? '' : 'bg-primary-50/60')
                      }
                    >
                      <span
                        className={
                          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ' +
                          type.tone
                        }
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        {!n.read && <span className="sr-only">Non lue. </span>}
                        <span className="block text-sm text-ink">{n.message}</span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {timeAgo(n.createdAt)}
                        </span>
                      </span>
                      {!n.read && (
                        <span
                          aria-hidden="true"
                          className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary-500"
                        />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </TabPanel>
      </div>
    </div>
  )
}
