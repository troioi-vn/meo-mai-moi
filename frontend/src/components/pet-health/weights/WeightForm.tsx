import React, { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Info } from 'lucide-react'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { Button } from '@/components/ui/button'
import { DialogClose } from '@/components/ui/dialog'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { YearMonthDatePicker } from '@/components/ui/YearMonthDatePicker'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { getLocalToday } from '@/lib/format-date'

export interface WeightFormValues {
  weight_kg: number | ''
  record_date: string
}

// Normalize date string to YYYY-MM-DD format for HTML date input
const normalizeDate = (dateStr: string | undefined | null): string => {
  if (!dateStr) return getLocalToday()
  // If already in YYYY-MM-DD format, return as-is
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  // Otherwise parse and convert
  const d = new Date(dateStr)
  return d.toISOString().split('T')[0] ?? ''
}

export const WeightForm: React.FC<{
  initial?: Partial<WeightFormValues>
  onSubmit: (values: {
    weight_kg: number
    record_date: string
    tare_weight_kg?: number | null
  }) => Promise<void>
  onCancel: () => void
  dialogTitle?: string
  submitting?: boolean
  serverError?: string | null
}> = ({ initial, onSubmit, onCancel, dialogTitle, submitting, serverError }) => {
  const { t } = useTranslation(['pets', 'common'])
  const id = useId()
  const [weight, setWeight] = useState<number | ''>(initial?.weight_kg ?? '')
  const [tare, setTare] = useState<number | ''>('')
  const [date, setDate] = useState<string>(() => normalizeDate(initial?.record_date))
  const [isTareHintOpen, setIsTareHintOpen] = useState(false)
  const draftSnapshot = JSON.stringify([weight, tare, date])
  const [initialDraftSnapshot] = useState(draftSnapshot)
  const dirty = draftSnapshot !== initialDraftSnapshot
  useDirtyFormState(dirty, !dialogTitle)
  const [errors, setErrors] = useState<{
    weight_kg?: string
    record_date?: string
  }>({})

  const weightNum = typeof weight === 'string' ? Number(weight) : weight
  const tareNum = typeof tare === 'string' ? Number(tare) : tare
  const netWeight = weightNum && tareNum > 0 ? weightNum - tareNum : null

  const tareExceedsWeight = netWeight !== null && netWeight <= 0

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault()
    const newErrors: typeof errors = {}
    if (!weightNum || Number.isNaN(weightNum) || weightNum <= 0) {
      newErrors.weight_kg = t('pets:weight.form.weightRequired')
    }
    if (!date) {
      newErrors.record_date = t('pets:weight.form.dateRequired')
    }
    if (tareExceedsWeight) {
      newErrors.weight_kg = t('pets:weight.form.tareExceedsWeight')
    }
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return
    // Submit net weight if tare is applied, otherwise raw weight
    const submitWeight = netWeight !== null && netWeight > 0 ? netWeight : weightNum
    await onSubmit({
      weight_kg: submitWeight,
      record_date: date,
      tare_weight_kg: tare === '' ? null : tareNum,
    })
  }

  const cancel = (
    <Button
      type="button"
      variant="outline"
      onClick={dialogTitle ? undefined : onCancel}
      disabled={submitting}
    >
      {t('common:actions.cancel')}
    </Button>
  )
  const save = (
    <Button
      type="submit"
      form={id}
      disabled={submitting}
      className={dialogTitle ? 'max-md:flex-1' : undefined}
    >
      {submitting ? t('pets:weight.form.saving') : t('pets:weight.form.save')}
    </Button>
  )
  const actions = dialogTitle ? (
    <div className="flex justify-end gap-2">
      <DialogClose asChild>{cancel}</DialogClose>
      {save}
    </div>
  ) : (
    <div className="flex gap-2">
      {save}
      {cancel}
    </div>
  )

  const form = (
    <form
      id={id}
      onSubmit={(e) => {
        void handleSubmit(e)
      }}
      className="space-y-4"
      noValidate
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-weight`} className="block text-sm font-medium">
            {t('pets:weight.form.weightLabel')}
          </label>
          <input
            id={`${id}-weight`}
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={weight}
            onChange={(e) => {
              setWeight(e.target.value === '' ? '' : Number(e.target.value))
            }}
            className="mt-1 w-full rounded-md border px-3 py-2 text-base md:text-sm"
            placeholder={t('pets:weight.form.weightPlaceholder')}
          />
          {errors.weight_kg && <p className="text-xs text-destructive mt-1">{errors.weight_kg}</p>}
        </div>
        <div>
          <label htmlFor={`${id}-date`} className="block text-sm font-medium">
            {t('pets:weight.form.dateLabel')}
          </label>
          <div className="mt-1">
            <YearMonthDatePicker
              id={`${id}-date`}
              value={date}
              onChange={setDate}
              placeholder={t('pets:weight.form.datePlaceholder')}
              className="w-full"
            />
          </div>
          {errors.record_date && (
            <p className="text-xs text-destructive mt-1">{errors.record_date}</p>
          )}
        </div>
      </div>

      <div>
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${id}-tare`} className="text-sm font-medium text-muted-foreground">
            {t('pets:weight.form.tareLabel')}
          </label>
          <TooltipProvider>
            <Tooltip open={isTareHintOpen} onOpenChange={setIsTareHintOpen}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t('pets:weight.form.tareTooltip')}
                  onClick={() => {
                    setIsTareHintOpen((prev) => !prev)
                  }}
                  className="inline-flex items-center"
                >
                  <Info className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t('pets:weight.form.tareTooltip')}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <input
          id={`${id}-tare`}
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={tare}
          onChange={(e) => {
            setTare(e.target.value === '' ? '' : Number(e.target.value))
          }}
          className="mt-1 w-full rounded-md border px-3 py-2 text-base sm:w-1/2 md:text-sm"
          placeholder={t('pets:weight.form.tarePlaceholder')}
        />
        {netWeight !== null && !tareExceedsWeight && (
          <p className="mt-1.5 text-sm font-medium text-muted-foreground">
            {t('pets:weight.form.netWeight', { weight: netWeight.toFixed(2) })}
          </p>
        )}
        {tareExceedsWeight && (
          <p className="mt-1 text-sm text-destructive">{t('pets:weight.form.tareExceedsWeight')}</p>
        )}
      </div>

      {serverError && <p className="text-sm text-destructive">{serverError}</p>}
      {!dialogTitle && actions}
    </form>
  )

  return dialogTitle ? (
    <ResponsiveDialog
      open
      title={dialogTitle}
      onOpenChange={onCancel}
      dirty={dirty}
      busy={submitting}
      footer={actions}
    >
      {form}
    </ResponsiveDialog>
  ) : (
    form
  )
}
