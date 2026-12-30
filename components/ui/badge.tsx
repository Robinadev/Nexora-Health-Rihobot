import { cn } from '@/lib/utils'

const styles: Record<string, string> = {
  scheduled: 'bg-primary/10 text-primary',
  completed: 'bg-foreground/10 text-foreground',
  cancelled: 'bg-destructive/10 text-destructive line-through',
  administrator: 'bg-accent/15 text-accent',
  receptionist: 'bg-primary/10 text-primary',
  clinician: 'bg-foreground/10 text-foreground',
  inactive: 'bg-muted text-muted-foreground',
}

export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize',
        styles[value] ?? 'bg-muted text-muted-foreground',
      )}
    >
      {label ?? value}
    </span>
  )
}
