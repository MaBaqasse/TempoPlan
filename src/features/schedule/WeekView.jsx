// P3 : Vue semaine
import TimeGrid from './TimeGrid'
import { addDays, weekStart } from './events'

export default function WeekView({ date, ...props }) {
  return <TimeGrid days={Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i))} {...props} />
}
