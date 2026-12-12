import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BanknoteArrowDown, BanknoteArrowUp, ChevronDown, WalletCards } from 'lucide-react'
import {
  useLedgers,
  useRestoreLedger,
  useTransactions,
  type Ledger,
  type LedgerTransaction,
} from '@/api/finance'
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
import { OfflineAwareRoute } from '@/components/layout/OfflineAwareRoute'
import { useInputsChanged } from '@/hooks/use-inputs-changed'

interface TransactionEditor {
  ledger: Ledger
  initialType?: 'income' | 'expense'
  transaction?: LedgerTransaction
}

export default function FinancePage() {
  const { key } = useLocation()
  const [editor, setEditor] = useState<TransactionEditor | null>(null)
  if (useInputsChanged([key]) && editor) setEditor(null)

  return (
    <>
      <OfflineAwareRoute>
        <FinanceWorkspacePage onOpenEditor={setEditor} />
      </OfflineAwareRoute>
      {editor && (
        <TransactionDialog
          {...editor}
          open
          onOpenChange={(open) => {
            if (!open) setEditor(null)
          }}
        />
      )}
    </>
  )
}

function FinanceWorkspacePage({
  onOpenEditor,
}: {
  onOpenEditor: (editor: TransactionEditor) => void
}) {
  const { t } = useTranslation(['finance', 'common'])
  const navigate = useNavigate()
  const { ledgerId: ledgerIdParam, area: areaParam } = useParams<{
    ledgerId?: string
    area?: string
  }>()
  const { data: ledgers, isPending, isError, isFetching, refetch } = useLedgers()
  const archived = useLedgers(true)
  const [setupOpen, setSetupOpen] = useState<boolean | null>(null)
  const selected = ledgers?.find((ledger) => String(ledger.id) === ledgerIdParam)
  const selectedId = selected?.id

  useEffect(() => {
    if (selectedId !== undefined) setLastLedgerId(selectedId)
  }, [selectedId])

  const setupDialog =
    setupOpen !== null ? (
      <LedgerSetupDialog
        open={setupOpen}
        onOpenChange={setSetupOpen}
        onCreated={(id) => {
          void navigate(financePath(id))
        }}
      />
    ) : null

  const activeListError = isError ? (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-destructive">
        {t('common:errors.generic')}
      </p>
      <Button
        variant="outline"
        size="sm"
        disabled={isFetching}
        onClick={() => {
          void refetch()
        }}
      >
        {t('common:status.retryConnection')}
      </Button>
    </div>
  ) : null

  if (!ledgers?.length) {
    const loading =
      isPending && ledgerIdParam ? (
        <PageContainer width="wide" className="py-6 sm:py-8">
          <FinanceWorkspaceSkeleton area={isFinanceArea(areaParam) ? areaParam : 'overview'} />
        </PageContainer>
      ) : (
        <LoadingState message={t('common:messages.loading')} />
      )
    return (
      <>
        <FinanceSetup
          onCreate={() => {
            setSetupOpen(true)
          }}
          archived={archived}
          activeListError={activeListError}
          loading={isPending || (!isError && archived.isPending) ? loading : undefined}
        />
        {setupDialog}
      </>
    )
  }

  if (!selected || !isFinanceArea(areaParam)) {
    const lastLedgerId = getLastLedgerId()
    const fallback = selected ?? ledgers.find((ledger) => ledger.id === lastLedgerId) ?? ledgers[0]
    return (
      <>
        {fallback && <Navigate to={financePath(fallback.id)} replace />}
        {setupDialog}
      </>
    )
  }

  const workspace = (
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
            onOpenEditor({ ledger: selected, initialType: 'income' })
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
            onOpenEditor({ ledger: selected, initialType: 'expense' })
          }}
        >
          <BanknoteArrowDown />
        </Button>
      </div>
      {activeListError && <div className="mb-6">{activeListError}</div>}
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
        onEditTransaction={(transaction) => {
          onOpenEditor({ ledger: selected, transaction })
        }}
      />
      <ArchivedLedgers query={archived} />
    </PageContainer>
  )

  return (
    <>
      {workspace}
      {setupDialog}
    </>
  )
}

function FinanceSetup({
  onCreate,
  archived,
  activeListError,
  loading,
}: {
  onCreate: () => void
  archived: ReturnType<typeof useLedgers>
  activeListError: ReactNode
  loading?: ReactNode
}) {
  const { t } = useTranslation('finance')
  if (loading) return loading

  const showOnboarding = !activeListError && !archived.isError && !archived.data?.length
  const createButton = (
    <Button onClick={onCreate}>
      {showOnboarding ? t('onboarding.start') : t('settings.createLedger')}
    </Button>
  )

  return (
    <PageContainer width={showOnboarding ? 'wide' : 'compact'}>
      {showOnboarding ? (
        <PageEmptyState
          icon={WalletCards}
          title={t('onboarding.title')}
          description={t('onboarding.description')}
          action={createButton}
        />
      ) : (
        <>
          <PageHeader title={t('title')} actions={createButton} />
          {activeListError && <div className="mt-8">{activeListError}</div>}
          {(!activeListError || Boolean(archived.data?.length)) && (
            <ArchivedLedgers query={archived} expanded />
          )}
        </>
      )}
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
  if (query.isError && !query.data?.length) {
    return (
      <p role="alert" className="mt-8 text-sm text-destructive">
        {t('common:errors.generic')}
      </p>
    )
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
