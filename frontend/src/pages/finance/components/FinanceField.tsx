import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'

export function FinanceField({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div>
      <Label htmlFor={htmlFor} className={htmlFor ? 'mb-1' : undefined}>
        {label}
      </Label>
      {children}
    </div>
  )
}
