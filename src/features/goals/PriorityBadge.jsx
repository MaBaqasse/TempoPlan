// P3 : Badge de priorite (score 0 a 100)
import Badge from '@/components/ui/Badge'

export default function PriorityBadge({ score }) {
  const variant = score >= 70 ? 'accent' : score >= 45 ? 'primary' : 'neutral'
  return <Badge variant={variant}>Priorité {score}/100</Badge>
}
