import { parseISO } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { useDashboard, type Ledger } from '@/api/finance'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { cn } from '@/lib/utils'
import { FinanceOverviewSkeleton } from './FinanceLoading'
import { TransactionRows } from './TransactionsPanel'
import { financeSummaryLayout } from './finance-summary-layout'
import { formatLedgerMoney } from '../finance-format'

export function OverviewPanel({ ledger }: { ledger: Ledger }) {
  const { t, i18n } = useTranslation(['finance', 'common'])
  const { data, isPending } = useDashboard(ledger.id)
  if (isPending) {
    return (
      <SkeletonRegion>
        <FinanceOverviewSkeleton />
      </SkeletonRegion>
    )
  }
  if (!data) {
    return <p className="text-sm text-destructive">{t('common:errors.generic')}</p>
  }
  const monthlyTotals = [
    ['income', data.current_month.income],
    ['expense', data.current_month.expense],
  ] as const
  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: 'short', year: 'numeric' })
  const money = (value: number) => formatLedgerMoney(value, ledger, i18n.language)

  return (
    <div className="space-y-6">
      <Card size="sm" className={financeSummaryLayout.card}>
        <CardContent className={financeSummaryLayout.content}>
          <dl className={financeSummaryLayout.totals}>
            <div className={financeSummaryLayout.net}>
              <dt className="text-sm text-muted-foreground">{t('summary.netThisMonth')}</dt>
              <dd className="text-xl/6 font-semibold wrap-anywhere min-[360px]:text-2xl/8">
                {/* A word joiner keeps the minus sign on the same line as the amount. */}
                {money(data.current_month.net_activity).replace(/^-/, '−\u2060')}
              </dd>
            </div>
            {monthlyTotals.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{t(`summary.${label}`)}</dt>
                <dd className="text-xs font-medium wrap-anywhere max-[360px]:tracking-tight min-[360px]:text-sm">
                  {money(value)}
                </dd>
              </div>
            ))}
          </dl>
          <p
            className={cn(
              financeSummaryLayout.previousMonth,
              'flex flex-wrap gap-x-3 text-xs wrap-anywhere text-muted-foreground'
            )}
          >
            <span className="basis-full sm:basis-auto lg:basis-full">
              {t('summary.previousMonth')}:
            </span>{' '}
            <span className="max-[360px]:basis-full">
              {t('summary.incomeShort')} {money(data.previous_month.income)}
            </span>{' '}
            <span className="max-[360px]:basis-full">
              {t('summary.expenseShort')} {money(data.previous_month.expense)}
            </span>
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('summary.recent')}</CardTitle>
        </CardHeader>
        <CardContent>
          <TransactionRows transactions={data.recent_transactions} ledger={ledger} />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownCard
          title={t('summary.spendingByCategory')}
          rows={data.spending_by_category}
          ledger={ledger}
        />
        <BreakdownCard
          title={t('summary.spendingByPet')}
          rows={data.spending_by_pet}
          ledger={ledger}
        />
        <BreakdownCard
          title={t('summary.incomeByCategory')}
          rows={data.income_by_category}
          ledger={ledger}
        />
        <Card>
          <CardHeader>
            <CardTitle>{t('summary.sixMonthTrend')}</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <td />
                  <th scope="col" className="pl-3 text-right font-normal">
                    {t('summary.incomeShort')}
                  </th>
                  <th scope="col" className="pl-3 text-right font-normal">
                    {t('summary.expenseShort')}
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {data.monthly_trend.map((row) => (
                  <tr key={row.month}>
                    <th scope="row" className="pt-2 text-left font-normal">
                      {monthFormat.format(parseISO(row.month))}
                    </th>
                    <td className="pt-2 pl-3 text-right text-emerald-700 dark:text-emerald-400">
                      {money(row.income)}
                    </td>
                    <td className="pt-2 pl-3 text-right">{money(row.expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('summary.byAccount')}</CardTitle>
            <CardDescription>{t('summary.allTime')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.accounts.map((account) => (
              <div key={account.id} className="flex flex-wrap justify-between gap-2 text-sm">
                <span>{account.name}</span>
                <span>
                  {t('summary.incomeShort')}{' '}
                  {formatLedgerMoney(account.income_minor, ledger, i18n.language)} ·{' '}
                  {t('summary.expenseShort')}{' '}
                  {formatLedgerMoney(account.expense_minor, ledger, i18n.language)} ·{' '}
                  {t('summary.netActivity')}{' '}
                  {formatLedgerMoney(account.net_activity_minor, ledger, i18n.language)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function BreakdownCard({
  title,
  rows,
  ledger,
}: {
  title: string
  rows: { id: number | null; name: string; total: number }[]
  ledger: Ledger
}) {
  const { i18n, t } = useTranslation('finance')
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{t('summary.thisMonth')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.length ? (
          rows.map((row) => (
            <div className="flex justify-between text-sm" key={`${String(row.id)}-${row.name}`}>
              <span>{row.name}</span>
              <strong>{formatLedgerMoney(row.total, ledger, i18n.language)}</strong>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">{t('summary.nothingThisMonth')}</p>
        )}
      </CardContent>
    </Card>
  )
}
