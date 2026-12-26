// P3 : Vue mois (glisser une activite flexible change son jour, pas son heure)
import { addDays, eventsOfDay, eventStyle, sameDay, weekStart } from './events'

export default function MonthView({ date, activities, onSelect, onDragStart, onDrop }) {
  const first = weekStart(new Date(date.getFullYear(), date.getMonth(), 1))
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i))

  return (
    <div className="overflow-x-auto rounded-card border border-primary-100 bg-white">
      <div className="grid min-w-[640px] grid-cols-7">
        {['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((d) => (
          <p key={d} className="py-2 text-center text-sm font-medium">{d}</p>
        ))}
        {days.map((day) => (
          <div
            key={day.toISOString()}
            className={`min-h-24 space-y-1 border-t border-l border-primary-100 p-1 ${day.getMonth() === date.getMonth() ? '' : 'bg-slate-50 text-slate-400'}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); onDrop(day) }}
          >
            <p className={`text-xs ${sameDay(day, new Date()) ? 'font-bold text-primary-600' : ''}`}>{day.getDate()}</p>
            {eventsOfDay(activities, day).map((ev) => (
              <button
                key={ev.activity.id}
                type="button"
                draggable={ev.activity.status !== 'terminee'}
                onDragStart={(e) => onDragStart(e, ev.activity)}
                onClick={() => onSelect(ev.activity)}
                title={ev.activity.title}
                className={`block w-full truncate rounded border-l-4 px-1 text-left text-xs ${eventStyle(ev)}`}
              >
                {ev.activity.title}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
