// P3 : grille horaire commune aux vues jour et semaine (glisser-deposer des flexibles)
import { eventsOfDay, eventStyle, sameDay } from './events'

const PX = 0.9 // pixels par minute

export default function TimeGrid({ days, activities, cfg, onSelect, onDragStart, onDrop }) {
  const columns = days.map((day) => ({ day, events: eventsOfDay(activities, day) }))
  const all = columns.flatMap((c) => c.events)
  const first = Math.floor(Math.min(cfg.startMin, ...all.map((e) => e.min)) / 60) * 60
  const last = Math.min(1440, Math.ceil(Math.max(cfg.endMin, ...all.map((e) => e.end)) / 60) * 60)
  const hours = Array.from({ length: (last - first) / 60 }, (_, i) => first / 60 + i)

  return (
    <div className="overflow-x-auto rounded-card border border-primary-100 bg-white">
      <div className="flex" style={{ minWidth: days.length > 1 ? 720 : undefined }}>
        <div className="w-12 shrink-0 pt-12 text-right text-xs text-muted">
          {hours.map((h) => <div key={h} style={{ height: 60 * PX }} className="pr-2">{h} h</div>)}
        </div>
        {columns.map(({ day, events }) => {
          const planned = events.reduce((sum, e) => sum + e.activity.durationMin, 0)
          const isoDay = day.getDay() || 7
          const available = cfg.days.has(isoDay) ? cfg.endMin - cfg.startMin : 0
          return (
            <div key={day.toISOString()} className="min-w-0 flex-1 border-l border-primary-100">
              <div className="h-12 border-b border-primary-100 text-center text-sm">
                <p className={sameDay(day, new Date()) ? 'font-bold text-primary-600' : 'font-medium'}>
                  {day.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}
                </p>
                {planned > available && <p className="text-xs text-orange-700">Journée chargée</p>}
              </div>
              <div
                className="relative"
                style={{
                  height: (last - first) * PX,
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${60 * PX - 1}px, var(--color-primary-100) ${60 * PX - 1}px ${60 * PX}px)`,
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const y = e.clientY - e.currentTarget.getBoundingClientRect().top
                  onDrop(day, (grab) => Math.max(0, Math.round((first + y / PX - grab) / 15) * 15))
                }}
              >
                {events.map((ev) => {
                  const overlapping = events.filter((o) => o.min < ev.end && ev.min < o.end)
                  const lane = overlapping.indexOf(ev)
                  return (
                    <button
                      key={ev.activity.id}
                      type="button"
                      draggable={ev.activity.status !== 'terminee'}
                      onDragStart={(e) => onDragStart(e, ev.activity, (e.clientY - e.currentTarget.getBoundingClientRect().top) / PX)}
                      onClick={() => onSelect(ev.activity)}
                      title={ev.activity.title}
                      className={`absolute overflow-hidden rounded-lg border-l-4 px-1.5 text-left text-xs ${eventStyle(ev)}`}
                      style={{
                        top: (ev.min - first) * PX,
                        height: Math.max(20, ev.activity.durationMin * PX - 2),
                        left: `${(lane * 100) / overlapping.length}%`,
                        width: `${100 / overlapping.length}%`,
                      }}
                    >
                      <span className="block truncate font-medium">{ev.activity.title}</span>
                      {ev.conflict && <span className="block">Conflit</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
