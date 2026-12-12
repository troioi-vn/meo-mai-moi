import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BanknoteArrowDown, BanknoteArrowUp, ChevronDown, WalletCards } from 'lucide-react'
import { useLedgers, useRestoreLedger, useTransactions, type Ledger } from '@/api/finance'
import { Button } from '@/components/ui/button'
import { SkeletonRows } from '@/components/ui/skeleton-layout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { LoadingState } from '@/components/ui/LoadingState'
import { FinanceWorkspaceSkeleton } from './components/FinanceLoading'
import { FinanceWorkspace } from './components/FinanceWorkspace'
import { LedgerSetupDialog } from './components/LedgerSetupDialog'
import { OverviewPanel } from './components/OverviewPanel'
import { TransactionDialog, TransactionRows } from './components/TransactionsPanel'
import { financePath, isFinanceArea } from './finance-route'
import { getLastLedgerId, setLastLedgerId } from '@/lib/last-ledger'
import { PageContainer, PageHeader } from '@/components/layout/PageLayout'
import { PageEmptyState } from '@/components/layout/PageEmptyState'

export default function FinancePage() {
  const { t } = useTranslation(['finance', 'common'])
  const navigate = useNavigate()
  const { ledgerId: ledgerIdParam, area: areaParam } = useParams<{
    ledgerId?: string
    area?: string
  }>()
  const { data: ledgers, isPending, isError } = useLedgers()
  const archived = useLedgers(true)
  const [quickTransactionType, setQuickTransactionType] = useState<'income' | 'expense' | null>(
    null
  )
  const selected = ledgers?.find((ledger) => String(ledger.id) === ledgerIdParam)
  const selectedId = selected?.id

  useEffect(() => {
    if (selectedId !== undefined) setLastLedgerId(selectedId)
  }, [selectedId])

  if (isPending || (ledgers?.length === 0 && !isError && archived.isPending)) {
    if (!ledgerIdParam || ledgers?.length === 0) {
      return <LoadingState message={t('common:messages.loading')} />
    }

    return (
      <PageContainer width="wide" className="py-6 sm:py-8">
        <FinanceWorkspaceSkeleton area={isFinanceArea(areaParam) ? areaParam : 'overview'} />
      </PageContainer>
    )
  }
  if (
    !ledgers ||
    (ledgers.length === 0 && !archived.data?.length && (isError || archived.isError))
  ) {
    return (
      <PageContainer width="wide" className="py-6 sm:py-8">
        <p role="alert" className="text-destructive">
          {t('common:errors.generic')}
        </p>
      </PageContainer>
    )
  }
  if (ledgers.length === 0) {
    return (
      <FinanceSetup
        onCreated={(id) => {
          void navigate(financePath(id))
        }}
        archived={archived}
      />
    )
  }

  if (!selected || !isFinanceArea(areaParam)) {
    const lastLedgerId = getLastLedgerId()
    const fallback = selected ?? ledgers.find((ledger) => ledger.id === lastLedgerId) ?? ledgers[0]
    return fallback ? <Navigate to={financePath(fallback.id)} replace /> : null
  }

  return (
    <PageContainer width="wide" className="py-6 sm:py-8">
      <div className="mb-6 flex min-w-0 items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold">
          {ledgers.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                className="inline-flex max-w-full items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
                aria-label={t('switchLedger')}
              >
                <span className="truncate">{selected.title}</span>
                <ChevronDown className="size-5 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {ledgers.map((ledger) => (
                  <DropdownMenuItem
                    key={ledger.id}
                    className={ledger.id === selected.id ? 'bg-accent font-medium' : undefined}
                    onClick={() => {
                      void navigate(financePath(ledger.id, areaParam))
                    }}
                  >
                    {ledger.title}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="block truncate">{selected.title}</span>
          )}
        </h1>
        <Button
          size="icon"
          variant="outline"
          className="text-emerald-700"
          aria-label={t('transactions.addIncome')}
          title={t('transactions.addIncome')}
          onClick={() => {
            setQuickTransactionType('income')
          }}
        >
          <BanknoteArrowUp />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="text-rose-700"
          aria-label={t('transactions.addExpense')}
          title={t('transactions.addExpense')}
          onClick={() => {
            setQuickTransactionType('expense')
          }}
        >
          <BanknoteArrowDown />
        </Button>
      </div>
      <FinanceWorkspace
        key={selected.id}
        ledger={selected}
        area={areaParam}
        onAreaChange={(area) => {
          void navigate(financePath(selected.id, area), { replace: true })
        }}
        onLedgerCreated={(id) => {
          void navigate(financePath(id))
        }}
      />
      <ArchivedLedgers query={archived} />
      {quickTransactionType && (
        <TransactionDialog
          ledger={selected}
          initialType={quickTransactionType}
          open
          onOpenChange={(open) => {
            if (!open) setQuickTransactionType(null)
          }}
        />
      )}
    </PageContainer>
  )
}

function FinanceSetup({
  onCreated,
  archived,
}: {
  onCreated: (id: number) => void
  archived: ReturnType<typeof useLedgers>
}) {
  const { t } = useTranslation('finance')
  const [open, setOpen] = useState(false)
  const hasArchived = Boolean(archived.data?.length)
  const createButton = (
    <Button
      onClick={() => {
        setOpen(true)
      }}
    >
      {hasArchived ? t('settings.createLedger') : t('onboarding.start')}
    </Button>
  )

  return (
    <PageContainer width={hasArchived ? 'compact' : 'wide'}>
      {hasArchived ? (
        <>
          <PageHeader title={t('title')} actions={createButton} />
          <ArchivedLedgers query={archived} expanded />
        </>
      ) : (
        <PageEmptyState
          icon={WalletCards}
          title={t('onboarding.title')}
          description={t('onboarding.description')}
          action={createButton}
        />
      )}
      <LedgerSetupDialog open={open} onOpenChange={setOpen} onCreated={onCreated} />
    </PageContainer>
  )
}

function ArchivedLedgers({
  query,
  expanded = false,
}: {
  query: ReturnType<typeof useLedgers>
  expanded?: boolean
}) {
  const { t } = useTranslation(['finance', 'common'])
  if (query.isPending) return <SkeletonRows count={1} className="mt-8" />
  if (query.isError && !query.data) {
    return <p className="mt-8 text-sm text-destructive">{t('common:errors.generic')}</p>
  }
  if (query.data.length === 0) return null

  const title = t('archived', { count: query.data.length })
  const ledgers = query.data.map((ledger) => <ArchivedLedger key={ledger.id} ledger={ledger} />)
  return expanded ? (
    <div className="mt-8 space-y-2">
      <h2 className="font-semibold">{title}</h2>
      {ledgers}
    </div>
  ) : (
    <details className="mt-8">
      <summary className="cursor-pointer text-sm text-muted-foreground">{title}</summary>
      <div className="mt-2 flex flex-wrap gap-2">{ledgers}</div>
    </details>
  )
}

function ArchivedLedger({ ledger }: { ledger: Ledger }) {
  const { t } = useTranslation('finance')
  const restore = useRestoreLedger(ledger.id)

  return (
    <details className="rounded border px-3 py-2 text-sm">
      <summary className="flex cursor-pointer items-center justify-between gap-3">
        <span>
          {ledger.title} · {ledger.currency_code}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={(event) => {
            event.preventDefault()
            void restore.mutateAsync()
          }}
        >
          {t('actions.restore')}
        </Button>
      </summary>
      <div className="mt-4 space-y-6">
        <OverviewPanel ledger={ledger} />
        <ArchivedTransactions ledger={ledger} />
      </div>
    </details>
  )
}

function ArchivedTransactions({ ledger }: { ledger: Ledger }) {
  const { t } = useTranslation('finance')
  const { data, isPending, isError } = useTransactions(ledger.id)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('areas.transactions')}</CardTitle>
      </CardHeader>
      <CardContent>
        <TransactionRows
          transactions={data?.items}
          loading={isPending}
          error={isError}
          ledger={ledger}
        />
      </CardContent>
    </Card>
  )
}
