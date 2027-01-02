import { useEffect, useId, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { useController, useForm, useWatch, type DefaultValues } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { onlineManager } from '@tanstack/react-query'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronDown,
  Download,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import {
  receiptUrl,
  useAccounts,
  useCategories,
  useCreateTransaction,
  useDeleteReceipt,
  useDeleteTransaction,
  useLedgerPets,
  useMembers,
  useTransactions,
  useUpdateTransaction,
  useUploadReceipt,
  type Ledger,
  type LedgerTransaction,
} from '@/api/finance'
import { Button } from '@/components/ui/button'
import { DialogClose } from '@/components/ui/dialog'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { formatDate, getLocalToday } from '@/lib/format-date'
import { generateQueueId } from '@/offline/queue-core'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { formatLedgerMoney } from '../finance-format'
import { FinanceField } from './FinanceField'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { SkeletonRows } from '@/components/ui/skeleton-layout'

export function TransactionsPanel({
  ledger,
  onEdit,
}: {
  ledger: Ledger
  onEdit: (transaction: LedgerTransaction) => void
}) {
  const { t } = useTranslation('finance')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const { data, isPending, isError } = useTransactions(ledger.id, filters)
  const { data: accounts } = useAccounts(ledger.id)
  const { data: categories } = useCategories(ledger.id)
  const { data: pets } = useLedgerPets(ledger.id)
  const { data: members } = useMembers(ledger.id)
  const setFilter = (name: string, value: string) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
      ...(name === 'page' ? {} : { page: '1' }),
    }))
  }
  const activeFilterCount = Object.entries(filters).filter(
    ([name, value]) => name !== 'page' && value
  ).length
  const resetFilters = () => {
    setFilters({})
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder={t('transactions.search')}
            value={filters.search ?? ''}
            onChange={(event) => {
              setFilter('search', event.target.value)
            }}
          />
        </div>
        <Button
          size="icon"
          variant="outline"
          className={cn(
            'relative',
            (filtersOpen || activeFilterCount > 0) && 'border-primary/40 bg-primary/10 text-primary'
          )}
          aria-label={t('transactions.toggleFilters')}
          aria-expanded={filtersOpen}
          onClick={() => {
            setFiltersOpen((current) => !current)
          }}
        >
          <SlidersHorizontal />
          {activeFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              {activeFilterCount}
            </span>
          )}
        </Button>
      </div>
      {filtersOpen && (
        <div className="overflow-hidden rounded-xl border bg-card/60 shadow-sm backdrop-blur-sm">
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <FilterSelect
              title={t('transactions.type')}
              label={t('transactions.allTypes')}
              value={filters.type ?? ''}
              onChange={(value) => {
                setFilter('type', value)
              }}
              options={[
                { id: 'income', name: t('types.income') },
                { id: 'expense', name: t('types.expense') },
              ]}
            />
            <FilterSelect
              title={t('transactions.account')}
              label={t('transactions.allAccounts')}
              value={filters.account_id ?? ''}
              onChange={(value) => {
                setFilter('account_id', value)
              }}
              options={(accounts ?? []).map((item) => ({ id: item.id, name: item.name }))}
            />
            <FilterSelect
              title={t('transactions.category')}
              label={t('transactions.allCategories')}
              value={filters.category_id ?? ''}
              onChange={(value) => {
                setFilter('category_id', value)
              }}
              options={(categories ?? []).map((item) => ({ id: item.id, name: item.name }))}
            />
            <FilterSelect
              title={t('transactions.pets')}
              label={t('transactions.allPets')}
              value={filters.pet_id ?? ''}
              onChange={(value) => {
                setFilter('pet_id', value)
              }}
              options={(pets ?? []).map((item) => ({ id: item.id, name: item.name }))}
            />
            <FilterSelect
              title={t('transactions.creator')}
              label={t('transactions.allCreators')}
              value={filters.creator_id ?? ''}
              onChange={(value) => {
                setFilter('creator_id', value)
              }}
              options={(members ?? []).map((item) => ({ id: item.user_id, name: item.name }))}
            />
            <FilterDate
              label={t('transactions.dateFrom')}
              value={filters.date_from ?? ''}
              onChange={(value) => {
                setFilter('date_from', value)
              }}
            />
            <FilterDate
              label={t('transactions.dateTo')}
              value={filters.date_to ?? ''}
              onChange={(value) => {
                setFilter('date_to', value)
              }}
            />
            {activeFilterCount > 0 && (
              <div className="flex items-end">
                <Button className="w-full sm:w-auto" variant="ghost" onClick={resetFilters}>
                  <RotateCcw />
                  {t('transactions.resetFilters')}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
      <TransactionRows
        transactions={data?.items}
        loading={isPending}
        error={isError}
        ledger={ledger}
        editable
        onEdit={onEdit}
      />
      {(data?.last_page ?? 1) > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            disabled={(data?.current_page ?? 1) <= 1}
            onClick={() => {
              setFilter('page', String((data?.current_page ?? 1) - 1))
            }}
          >
            {t('actions.previous')}
          </Button>
          <span className="text-sm">
            {data?.current_page} / {data?.last_page}
          </span>
          <Button
            variant="outline"
            disabled={(data?.current_page ?? 1) >= (data?.last_page ?? 1)}
            onClick={() => {
              setFilter('page', String((data?.current_page ?? 1) + 1))
            }}
          >
            {t('actions.next')}
          </Button>
        </div>
      )}
    </div>
  )
}

function FilterSelect({
  title,
  label,
  value,
  onChange,
  options,
}: {
  title: string
  label: string
  value: string
  onChange: (value: string) => void
  options: { id: number | string; name: string }[]
}) {
  return (
    <label className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <Select
        value={value || 'all'}
        onValueChange={(nextValue) => {
          onChange(nextValue === 'all' ? '' : nextValue)
        }}
      >
        <SelectTrigger className="w-full border-0 bg-muted/60 shadow-none focus-visible:ring-ring">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{label}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={String(option.id)}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

function FilterDate({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Input
        className="h-9 border-0 bg-muted/60 text-sm shadow-none focus-visible:ring-ring"
        type="date"
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
        }}
      />
    </label>
  )
}

export function TransactionRows({
  transactions,
  loading = false,
  error = false,
  ledger,
  editable = false,
  onEdit,
}: {
  transactions?: LedgerTransaction[]
  loading?: boolean
  error?: boolean
  ledger: Ledger
  editable?: boolean
  onEdit?: (transaction: LedgerTransaction) => void
}) {
  const { t, i18n } = useTranslation(['finance', 'common'])
  if (loading) return <SkeletonRows leading rowClassName="p-4" />
  if (error && !transactions) {
    return <p className="text-sm text-destructive">{t('common:errors.generic')}</p>
  }
  if (!transactions?.length)
    return (
      <div className="rounded-xl border bg-card/60 px-4 py-10 text-center text-muted-foreground">
        {t('transactions.empty')}
      </div>
    )

  return (
    <div className="divide-y overflow-hidden rounded-xl border bg-card/60 shadow-sm">
      {transactions.map((item) => (
        <div
          key={item.id}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 p-4 sm:items-center"
        >
          <div
            className={cn(
              'mt-0.5 flex size-9 items-center justify-center rounded-full sm:row-span-2',
              item.type === 'income'
                ? 'bg-emerald-500/10 text-emerald-600'
                : 'bg-rose-500/10 text-rose-600'
            )}
          >
            {item.type === 'income' ? (
              <ArrowUpCircle className="size-5" />
            ) : (
              <ArrowDownCircle className="size-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium">
              {item.description ?? item.category_name ?? t(`types.${item.type}`)}
            </p>
            <p
              className={cn(
                'mt-0.5 text-base font-semibold tabular-nums sm:hidden',
                item.type === 'income' && 'text-emerald-700 dark:text-emerald-400'
              )}
            >
              {item.type === 'income' ? '+' : '−'}
              {formatLedgerMoney(item.amount_minor, ledger, i18n.language)}
            </p>
          </div>
          <div className="flex items-center gap-1 justify-self-end">
            {item.has_receipt && (
              <Button asChild size="icon-sm" variant="ghost">
                <a
                  href={receiptUrl(ledger.id, item.id)}
                  aria-label={t('transactions.downloadReceipt')}
                >
                  <Download />
                </a>
              </Button>
            )}
            {editable && onEdit && (
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => {
                  onEdit(item)
                }}
                aria-label={t('actions.edit')}
              >
                <Pencil />
              </Button>
            )}
          </div>
          <div className="col-span-2 col-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:col-span-1">
            <span>{formatDate(item.occurred_on, i18n.language, 'short')}</span>
            <span aria-hidden="true">·</span>
            <span>{item.account_name}</span>
            {item.category_name && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.category_name}</span>
              </>
            )}
            {item.pets.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.pets.map((pet) => pet.name).join(', ')}</span>
              </>
            )}
          </div>
          <p
            className={cn(
              'col-start-3 row-start-2 hidden self-start whitespace-nowrap text-sm font-semibold tabular-nums sm:block',
              item.type === 'income' && 'text-emerald-700 dark:text-emerald-400'
            )}
          >
            {item.type === 'income' ? '+' : '−'}
            {formatLedgerMoney(item.amount_minor, ledger, i18n.language)}
          </p>
        </div>
      ))}
    </div>
  )
}

interface TransactionDraft {
  type: 'income' | 'expense'
  amount: string
  occurred_on: string
  account_id: number | null
  category_id: number | null
  description: string
  pet_ids: number[]
}

type TransactionBody = TransactionDraft & { account_id: number }

function transactionChanges(previous: DefaultValues<TransactionDraft>, current: TransactionBody) {
  const changes: Partial<TransactionBody> = {}
  if (previous.amount !== current.amount) changes.amount = current.amount
  if (previous.description !== current.description) changes.description = current.description
  if (previous.occurred_on !== current.occurred_on) changes.occurred_on = current.occurred_on
  if (previous.account_id !== current.account_id) changes.account_id = current.account_id
  if (previous.type !== current.type) changes.type = current.type
  // Changing type clears the category, even if the draft started without one.
  if (changes.type || previous.category_id !== current.category_id) {
    changes.category_id = current.category_id
  }
  if (previous.pet_ids?.join(',') !== current.pet_ids.join(',')) {
    changes.pet_ids = current.pet_ids
  }
  return changes
}

const DETAIL_FIELDS = ['occurred_on', 'account_id', 'description', 'receipt'] as const
const TRANSACTION_FIELDS = ['amount', 'type', 'category_id', 'pet_ids', ...DETAIL_FIELDS] as const
type TransactionField = (typeof TRANSACTION_FIELDS)[number]

// The finance API returns money errors as messages without a field name.
const AMOUNT_ERROR =
  /^(Amount (must be positive|supports at most \d+ decimal places)|Enter a valid amount)\.$/

export function TransactionDialog({
  ledger,
  transaction,
  initialType = 'expense',
  open,
  onOpenChange,
}: {
  ledger: Ledger
  transaction?: LedgerTransaction | null
  initialType?: 'income' | 'expense'
  open: boolean
  onOpenChange: (value: boolean) => void
}) {
  const { t, i18n } = useTranslation(['finance', 'common'])
  const isOnline = useNetworkStatus()
  const id = useId()
  const { data: accounts } = useAccounts(ledger.id)
  const { data: categories } = useCategories(ledger.id)
  const { data: pets } = useLedgerPets(ledger.id)
  const create = useCreateTransaction(ledger.id)
  const update = useUpdateTransaction(ledger.id)
  const uploadReceipt = useUploadReceipt(ledger.id)
  const deleteReceipt = useDeleteReceipt(ledger.id)
  const remove = useDeleteTransaction(ledger.id)
  const [defaultDate] = useState(getLocalToday)
  const {
    control,
    register,
    handleSubmit,
    setError,
    reset,
    clearErrors,
    formState: { errors, isDirty, defaultValues },
  } = useForm<TransactionDraft>({
    defaultValues: {
      type: transaction?.type ?? initialType,
      amount: transaction?.amount ?? '',
      occurred_on: transaction?.occurred_on ?? defaultDate,
      account_id: transaction?.account_id ?? null,
      category_id: transaction?.category_id ?? null,
      description: transaction?.description ?? '',
      pet_ids:
        transaction?.pets
          .flatMap((pet) => (pet.id == null ? [] : [pet.id]))
          .sort((left, right) => left - right) ?? [],
    },
  })
  const { field: type } = useController({ control, name: 'type' })
  const { field: account } = useController({ control, name: 'account_id' })
  const { field: category } = useController({ control, name: 'category_id' })
  const { field: petIds } = useController({ control, name: 'pet_ids' })
  const [amount, date] = useWatch({ control, name: ['amount', 'occurred_on'] })
  const [defaultAccountId, setDefaultAccountId] = useState<number>()
  const [receipt, setReceipt] = useState<File | null>(null)
  const [hasReceipt, setHasReceipt] = useState(Boolean(transaction?.has_receipt))
  const [detailsOpen, setDetailsOpen] = useState(Boolean(transaction))
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState(transaction?.id)
  const pendingCreate = useRef<{ key: string; body: TransactionBody } | null>(null)
  const activeAccounts = accounts?.filter((item) => !item.archived_at) ?? []
  if (defaultAccountId === undefined && activeAccounts[0]) {
    setDefaultAccountId(activeAccounts[0].id)
  }
  const accountId = account.value ?? defaultAccountId
  const accountName =
    accounts?.find((item) => item.id === accountId)?.name ??
    (accountId === transaction?.account_id ? transaction?.account_name : undefined)
  const matchingCategories =
    categories?.filter(
      (item) => !item.archived_at && (item.applies_to === type.value || item.applies_to === 'both')
    ) ?? []
  const selectedCategoryName =
    categories?.find((item) => item.id === category.value)?.name ??
    (category.value === transaction?.category_id ? transaction.category_name : undefined)
  const dirty = isDirty || receipt !== null
  const busy = saving || deleteReceipt.isPending || remove.isPending

  const errorMessage = (field: TransactionField) =>
    field === 'receipt' ? errors.root?.receipt?.message : errors[field]?.message
  const invalidField = [...DETAIL_FIELDS, 'amount' as const].find((name) => errorMessage(name))
  useEffect(() => {
    if (!invalidField || busy || (!detailsOpen && invalidField !== 'amount')) return
    document.getElementById(`${id}-${invalidField}`)?.focus()
  }, [busy, detailsOpen, id, invalidField])

  const showError = (error: unknown, receiptFailed = false) => {
    const response = isAxiosError<{ message?: string; errors?: Record<string, string[]> } | null>(
      error
    )
      ? error.response
      : undefined
    const message = response?.data?.message
    if (receiptFailed) {
      setError('root.save', { message: t('errors.receiptAfterSave') })
      const receiptError = response?.data?.errors?.receipt?.join(' ') ?? message
      if (receiptError) setError('root.receipt', { message: receiptError })
      setDetailsOpen(true)
      return
    }
    if (response?.status === 422 && message) {
      if (AMOUNT_ERROR.test(message)) {
        setError('amount', {
          message: t('errors.savePrecision', { count: ledger.currency.minor_units }),
        })
        return
      }
      if (message === 'Amount is too large.') {
        setError('amount', { message: t('errors.amountTooLarge') })
        return
      }
    }
    if (response?.status === 422 && message === 'Unsupported currency precision.') {
      setError('root.save', { message: t('errors.save') })
      return
    }

    const invalidFields = TRANSACTION_FIELDS.filter(
      (name) => response?.data?.errors?.[name]?.length
    )
    for (const name of invalidFields) {
      setError(name === 'receipt' ? 'root.receipt' : name, {
        message: response?.data?.errors?.[name]?.join(' '),
      })
    }
    if (invalidFields.length === 0) setError('root.save', { message: message ?? t('errors.save') })
    if (
      (response?.status === 422 && invalidFields.length === 0) ||
      DETAIL_FIELDS.some((name) => invalidFields.includes(name))
    ) {
      setDetailsOpen(true)
    }
  }

  const submit = async (draft: TransactionDraft) => {
    if (!onlineManager.isOnline() || busy || !draft.amount || accountId == null) return
    clearErrors()
    if (!draft.occurred_on) {
      setDetailsOpen(true)
      setError('occurred_on', { message: t('errors.dateRequired') })
      return
    }

    const current = { ...draft, account_id: accountId }
    let previous = defaultValues
    let transactionId = savedId
    let uploading = false
    setSaving(true)
    try {
      if (transactionId == null) {
        // A lost response may hide a committed POST. Replay its exact body before applying edits.
        const attempt = pendingCreate.current ?? { key: generateQueueId(), body: current }
        pendingCreate.current = attempt
        const saved = await create.mutateAsync({ ...attempt.body, idempotencyKey: attempt.key })
        pendingCreate.current = null
        transactionId = saved.id
        setSavedId(saved.id)
        previous = attempt.body
        reset(attempt.body)
        if (attempt.body !== current) reset(current, { keepDefaultValues: true })
      }

      const changes = transactionChanges(previous ?? {}, current)
      if (Object.keys(changes).length > 0) {
        if (!onlineManager.isOnline()) return
        await update.mutateAsync({ transactionId, body: changes })
        reset(current)
      }
      if (receipt) {
        if (!onlineManager.isOnline()) {
          showError(null, true)
          return
        }
        uploading = true
        await uploadReceipt.mutateAsync({ transactionId, file: receipt })
      }
      onOpenChange(false)
    } catch (error) {
      // A validation rejection confirms that this create did not commit.
      if (isAxiosError(error) && error.response?.status === 422) pendingCreate.current = null
      showError(error, uploading)
    } finally {
      setSaving(false)
    }
  }

  const removeReceipt = async () => {
    if (!transaction || !onlineManager.isOnline()) return
    clearErrors()
    try {
      await deleteReceipt.mutateAsync(transaction.id)
      setHasReceipt(false)
    } catch (error) {
      showError(error)
    }
  }

  const fieldProps = (field: TransactionField) => ({
    id: `${id}-${field}`,
    'aria-invalid': errorMessage(field) ? true : undefined,
    'aria-describedby': errorMessage(field) ? `${id}-${field}-error` : undefined,
  })

  const fieldError = (field: TransactionField) => {
    const message = errorMessage(field)
    return (
      message && (
        <p id={`${id}-${field}-error`} className="mt-1 text-sm text-destructive" role="alert">
          {message}
        </p>
      )
    )
  }

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={
          transaction
            ? t('transactions.edit')
            : type.value === 'income'
              ? t('transactions.addIncome')
              : t('transactions.addExpense')
        }
        className="sm:max-w-lg"
        dirty={dirty}
        busy={busy}
        footer={
          <div className="space-y-2">
            {!isOnline && <p role="status">{t('common:status.connectionLost')}</p>}
            {errors.root?.save?.message && (
              <p className="text-sm text-destructive" role="alert">
                {errors.root.save.message}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              {transaction && (
                <Button
                  className="mr-auto"
                  size="icon"
                  variant="destructive"
                  aria-label={t('actions.delete')}
                  title={t('actions.delete')}
                  disabled={busy || !isOnline}
                  onClick={() => {
                    setDeleteOpen(true)
                  }}
                >
                  <Trash2 />
                </Button>
              )}
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={busy}>
                  {t('actions.cancel')}
                </Button>
              </DialogClose>
              <Button
                type="submit"
                form={id}
                className="max-md:flex-1"
                disabled={!isOnline || !amount || accountId == null || busy}
              >
                {t('actions.save')}
              </Button>
            </div>
          </div>
        }
      >
        <form
          id={id}
          className="space-y-4"
          onSubmit={(event) => {
            void handleSubmit(submit)(event)
          }}
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <FinanceField
              label={`${t('transactions.amount')} (${ledger.currency_code})`}
              htmlFor={`${id}-amount`}
            >
              <Input
                {...fieldProps('amount')}
                inputMode="decimal"
                {...register('amount')}
                placeholder={ledger.currency.minor_units === 0 ? '100000' : '100.00'}
                className="h-12 text-2xl font-semibold tabular-nums md:text-2xl"
              />
              {fieldError('amount')}
            </FinanceField>
            <FinanceField label={t('transactions.type')} htmlFor={`${id}-type`}>
              <Select
                value={type.value}
                onValueChange={(nextValue: 'income' | 'expense') => {
                  type.onChange(nextValue)
                  category.onChange(null)
                }}
              >
                <SelectTrigger {...fieldProps('type')} className="w-full data-[size=default]:h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">{t('types.expense')}</SelectItem>
                  <SelectItem value="income">{t('types.income')}</SelectItem>
                </SelectContent>
              </Select>
              {fieldError('type')}
            </FinanceField>
          </div>
          <FinanceField label={t('transactions.category')} htmlFor={`${id}-category_id`}>
            <Select
              value={category.value == null ? 'none' : String(category.value)}
              onValueChange={(value) => {
                category.onChange(value === 'none' ? null : Number(value))
              }}
            >
              <SelectTrigger {...fieldProps('category_id')} className="w-full">
                <SelectValue>{selectedCategoryName ?? '—'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {matchingCategories.map((category) => (
                  <SelectItem key={category.id} value={String(category.id)}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldError('category_id')}
          </FinanceField>
          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-medium">{t('transactions.pets')}</legend>
            <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
              {(pets ?? []).map((pet) => (
                <Label
                  key={pet.id}
                  className="min-h-9 max-w-full gap-2 rounded-md border px-2.5 py-2 font-normal"
                >
                  <Checkbox
                    checked={petIds.value.includes(pet.id)}
                    onCheckedChange={(checked) => {
                      petIds.onChange(
                        checked
                          ? [...petIds.value, pet.id].sort((left, right) => left - right)
                          : petIds.value.filter((petId) => petId !== pet.id)
                      )
                    }}
                  />
                  {pet.name}
                </Label>
              ))}
              {transaction?.pets
                .filter((pet) => !pets?.some((available) => available.id === pet.id))
                .map((pet) => (
                  <span
                    key={pet.id ?? pet.name_snapshot}
                    className="rounded-md border px-2.5 py-2 text-muted-foreground"
                  >
                    {pet.name}
                  </span>
                ))}
            </div>
            {fieldError('pet_ids')}
          </fieldset>
          <div className="rounded-lg border">
            <button
              type="button"
              aria-expanded={detailsOpen}
              aria-controls={`${id}-details`}
              aria-labelledby={`${id}-details-label`}
              aria-describedby={detailsOpen ? undefined : `${id}-details-summary`}
              className="flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={() => {
                setDetailsOpen(!detailsOpen)
              }}
            >
              <span className="min-w-0">
                <span id={`${id}-details-label`} className="block font-medium">
                  {t('transactions.moreDetails')}
                </span>
                {!detailsOpen && (
                  <span
                    id={`${id}-details-summary`}
                    className="block break-words text-sm text-muted-foreground"
                  >
                    {accountName ?? '—'} · {formatDate(date, i18n.language)}
                  </span>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn('size-4 shrink-0 text-muted-foreground', detailsOpen && 'rotate-180')}
              />
            </button>
            <div id={`${id}-details`} hidden={!detailsOpen} className="space-y-3 px-3 pb-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <FinanceField label={t('transactions.date')} htmlFor={`${id}-occurred_on`}>
                  <Input
                    {...fieldProps('occurred_on')}
                    type="date"
                    {...register('occurred_on')}
                    className="min-w-0 text-base md:text-sm"
                  />
                  {fieldError('occurred_on')}
                </FinanceField>
                <FinanceField label={t('transactions.account')} htmlFor={`${id}-account_id`}>
                  <Select
                    value={accountId == null ? '' : String(accountId)}
                    onValueChange={(value) => {
                      const selected = Number(value)
                      account.onChange(
                        savedId == null && selected === defaultAccountId ? null : selected
                      )
                    }}
                  >
                    <SelectTrigger {...fieldProps('account_id')} className="w-full">
                      <SelectValue placeholder="—">{accountName}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {activeAccounts.map((account) => (
                        <SelectItem key={account.id} value={String(account.id)}>
                          {account.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldError('account_id')}
                </FinanceField>
              </div>
              <FinanceField label={t('transactions.description')} htmlFor={`${id}-description`}>
                <Textarea
                  {...fieldProps('description')}
                  {...register('description')}
                  className="text-base md:text-sm"
                />
                {fieldError('description')}
              </FinanceField>
              <FinanceField label={t('transactions.receipt')} htmlFor={`${id}-receipt`}>
                <Input
                  {...fieldProps('receipt')}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(event) => {
                    setReceipt(event.target.files?.[0] ?? null)
                  }}
                />
                {fieldError('receipt')}
                {hasReceipt && (
                  <Button
                    className="mt-2"
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || !isOnline}
                    onClick={() => void removeReceipt()}
                  >
                    {t('transactions.removeReceipt')}
                  </Button>
                )}
              </FinanceField>
            </div>
          </div>
        </form>
      </ResponsiveDialog>
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('actions.delete')}</AlertDialogTitle>
            <AlertDialogDescription>{t('transactions.confirmDelete')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!isOnline || remove.isPending}
              onClick={() => {
                if (!transaction || !onlineManager.isOnline()) return
                void remove.mutateAsync(transaction.id).then(() => {
                  setDeleteOpen(false)
                  onOpenChange(false)
                })
              }}
            >
              {t('actions.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
