// P3 : Vue jour
import TimeGrid from './TimeGrid'

export default function DayView({ date, ...props }) {
  return <TimeGrid days={[date]} {...props} />
}
