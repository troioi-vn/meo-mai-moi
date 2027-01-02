import { formatMoneyMinor, type Ledger } from '@/api/finance'

/** A word joiner keeps a minus sign on the same line as its amount. */
export const formatLedgerMoney = (amount: number, ledger: Ledger, locale: string) =>
  formatMoneyMinor(amount, ledger.currency, locale).replace(/^-/, '−\u2060')
