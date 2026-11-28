// P1 : état global des notifications (partagé entre le moteur et la cloche)
import { create } from 'zustand'
import * as service from '@/services/notificationService'

export const useNotificationStore = create((set) => ({
  items: service.listNotifications(),

  refresh() {
    set({ items: service.listNotifications() })
  },

  markAsRead(id) {
    service.markAsRead(id)
    set({ items: service.listNotifications() })
  },

  markAllAsRead() {
    service.markAllAsRead()
    set({ items: service.listNotifications() })
  },
}))
