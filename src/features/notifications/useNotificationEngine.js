// P1 : fait tourner les notifications pendant que l’application est ouverte.
// Vérifie les activités : à chaque changement de page, toutes les 30 secondes,
// et quand l’onglet redevient visible. Utilisé une seule fois, dans AppLayout.
import { useEffect } from 'react'
import { syncNotifications } from '@/services/notificationService'
import { getSettings } from '@/services/settingsService'
import { useNotificationStore } from '@/store/notificationStore'

const CHECK_EVERY_MS = 30000
const MAX_POPUPS = 3 // évite d’inonder l’écran si plusieurs notifications arrivent d’un coup

function showBrowserAlerts(created) {
  if (created.length === 0) return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (!getSettings().notifications.browserAlerts) return

  const show = (body, tag) => {
    try {
      const popup = new Notification('TempoPlan', { body, tag })
      popup.onclick = () => {
        window.focus()
        popup.close()
      }
    } catch {
      /* certains navigateurs mobiles refusent ce constructeur */
    }
  }

  created.slice(0, MAX_POPUPS).forEach((n) => show(n.message, n.key))
  if (created.length > MAX_POPUPS) show('Et ' + (created.length - MAX_POPUPS) + ' autre(s) notification(s).', 'tempoplan-suite')
}

export function useNotificationEngine(pathname) {
  const refresh = useNotificationStore((s) => s.refresh)

  const run = () => {
    const created = syncNotifications()
    refresh()
    showBrowserAlerts(created)
  }

  // À chaque changement de page (par exemple juste après l’ajout d’une activité)
  useEffect(() => {
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Toutes les 30 secondes, et quand on revient sur l’onglet
  useEffect(() => {
    const timer = setInterval(run, CHECK_EVERY_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
