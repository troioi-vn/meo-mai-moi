import { describe, expect, it, vi } from 'vite-plus/test'
import { HttpResponse, delay, http } from 'msw'
import { format, startOfMonth, subMonths } from 'date-fns'
import { onlineManager } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { act, renderWithRouter, screen, waitFor, within } from '@/testing'
import { server } from '@/testing/mocks/server'
import {
  cashAccount,
  financeLedger,
  transactionPage,
  veterinaryCategory,
  veterinaryTransaction,
} from '../finance-test-fixtures'
import { AccountsPanel } from './AccountsPanel'
import { CategoriesPanel } from './CategoriesPanel'
import { OverviewPanel } from './OverviewPanel'
import { TransactionDialog, TransactionsPanel } from './TransactionsPanel'
import { PetFinanceSection } from '@/components/finance/PetFinanceSection'
import FinancePage from '../FinancePage'

const api = 'http://localhost:3000/api/ledgers/7'

function transactionValidationError(message: string, errors?: Record<string, string[]>) {
  return HttpResponse.json(
    { success: false, data: null, message, error: message, ...(errors && { errors }) },
    { status: 422 }
  )
}

function transactionDependencies() {
  return [
    http.get(`${api}/accounts`, () => HttpResponse.json({ success: true, data: [cashAccount] })),
    http.get(`${api}/categories`, () =>
      HttpResponse.json({ success: true, data: [veterinaryCategory] })
    ),
    http.get(`${api}/pets`, () =>
      HttpResponse.json({
        success: true,
        data: [{ id: 41, name: 'Miso', can_view_profile: true, sources: ['ledger'] }],
      })
    ),
    http.get(`${api}/members`, () =>
      HttpResponse.json({
        success: true,
        data: [{ user_id: 51, name: 'Athanasius', start_at: '2026-01-01' }],
      })
    ),
  ]
}

function renderFinanceTransactions() {
  const page = <FinancePage />
  return renderWithRouter(page, {
    route: '/finance/7/transactions',
    routes: [{ path: '/finance/:ledgerId?/:area?', element: page }],
  })
}

const ledgerList = http.get('http://localhost:3000/api/ledgers', ({ request }) =>
  HttpResponse.json({
    success: true,
    data: new URL(request.url).searchParams.has('archived') ? [] : [financeLedger],
  })
)

describe('TransactionsPanel', () => {
  it('closes a pristine editor on Back to a different ledger', async () => {
    const otherLedger = { ...financeLedger, id: 8, title: 'Other ledger' }
    server.use(
      ...transactionDependencies(),
      http.get('http://localhost:3000/api/ledgers', ({ request }) =>
        HttpResponse.json({
          success: true,
          data: new URL(request.url).searchParams.has('archived')
            ? []
            : [financeLedger, otherLedger],
        })
      ),
      http.get('http://localhost:3000/api/ledgers/:ledger/transactions', () =>
        HttpResponse.json({ success: true, data: transactionPage([]) })
      )
    )
    let goBack: () => void
    function Workspace() {
      const navigate = useNavigate()
      goBack = () => {
        void navigate(-1)
      }
      return <FinancePage />
    }
    const { user } = renderWithRouter(<Workspace />, {
      initialEntries: ['/finance/8/transactions', '/finance/7/transactions'],
      routes: [{ path: '/finance/:ledgerId/:area', element: <Workspace /> }],
    })
    await user.click(await screen.findByRole('button', { name: 'Add expense' }))
    expect(await screen.findByRole('dialog')).toBeVisible()
    act(() => {
      goBack()
    })
    expect(await screen.findByText('Other ledger')).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('lists transactions, exposes filters, and deletes from the edit dialog', async () => {
    let transactions = [veterinaryTransaction]
    const deleteRequest = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    server.use(
      ledgerList,
      ...transactionDependencies(),
      http.get(`${api}/transactions`, () =>
        HttpResponse.json({ success: true, data: transactionPage(transactions) })
      ),
      http.delete(`${api}/transactions/31`, () => {
        deleteRequest()
        transactions = []
        return new HttpResponse(null, { status: 204 })
      })
    )

    const { user } = renderFinanceTransactions()
    expect(await screen.findByText('Annual check-up')).toBeInTheDocument()
    expect(screen.getAllByText(/Miso/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Add transaction' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show transaction filters' }))
    expect(screen.getByText('Creator')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show transaction filters' })).toHaveAttribute(
      'aria-expanded',
      'true'
    )

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    const confirmation = await screen.findByRole('alertdialog')
    await user.click(within(confirmation).getByRole('button', { name: 'Delete' }))

    await waitFor(() => {
      expect(deleteRequest).toHaveBeenCalledOnce()
    })
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
  })

  it('renders the empty transaction state', async () => {
    server.use(
      ...transactionDependencies(),
      http.get(`${api}/transactions`, () =>
        HttpResponse.json({ success: true, data: transactionPage([]) })
      )
    )

    renderWithRouter(<TransactionsPanel ledger={financeLedger} onEdit={vi.fn()} />)
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
  })
})

describe('TransactionDialog', () => {
  it('preserves another member’s new amount and historical pets on a description edit', async () => {
    const update = vi.fn()
    const transaction = {
      ...veterinaryTransaction,
      pets: [...veterinaryTransaction.pets, { id: null, name: 'Nori', name_snapshot: 'Nori' }],
    }
    const serverTransaction = { ...transaction, amount: '420000', amount_minor: 420000 }
    server.use(
      ...transactionDependencies(),
      http.put(`${api}/transactions/31`, async ({ request }) => {
        const changes = await request.json()
        update(changes)
        Object.assign(serverTransaction, changes)
        return HttpResponse.json({ success: true, data: serverTransaction })
      })
    )
    const { user } = renderWithRouter(
      <TransactionDialog
        ledger={financeLedger}
        transaction={transaction}
        open
        onOpenChange={vi.fn()}
      />
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Nori')).toBeVisible()
    act(() => {
      onlineManager.setOnline(false)
    })
    try {
      await user.type(within(dialog).getByLabelText('Description'), ' updated')
    } finally {
      act(() => {
        onlineManager.setOnline(true)
      })
    }
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(update).toHaveBeenCalledOnce()
    })
    expect(update.mock.lastCall?.[0]).toMatchObject({ description: 'Annual check-up updated' })
    expect(update.mock.lastCall?.[0]).not.toHaveProperty('pet_ids')
    expect(update).toHaveBeenCalledWith({ description: 'Annual check-up updated' })
    expect(serverTransaction.amount).toBe('420000')
  })

  it.each([
    { scenario: 'lost response', reachedServer: true, editedAmount: false },
    { scenario: 'lost response followed by an edit', reachedServer: true, editedAmount: true },
    { scenario: 'request never arrived', reachedServer: false, editedAmount: false },
  ])(
    'resolves the original create on retry after $scenario',
    async ({ reachedServer, editedAmount }) => {
      const posts: { key: string | null; body: string }[] = []
      const created = new Set<string | null>()
      const update = vi.fn()
      server.use(
        ...transactionDependencies(),
        http.post(`${api}/transactions`, async ({ request }) => {
          const key = request.headers.get('Idempotency-Key')
          posts.push({ key, body: await request.text() })
          if (reachedServer || posts.length > 1) created.add(key)
          if (posts.length === 1) return HttpResponse.error()
          return HttpResponse.json({ success: true, data: veterinaryTransaction }, { status: 201 })
        }),
        http.put(`${api}/transactions/31`, async ({ request }) => {
          update(await request.json())
          return HttpResponse.json({
            success: true,
            data: { ...veterinaryTransaction, amount: '420000', amount_minor: 420000 },
          })
        })
      )
      const close = vi.fn()
      const { user } = renderWithRouter(
        <TransactionDialog ledger={financeLedger} open onOpenChange={close} />
      )
      const dialog = within(await screen.findByRole('dialog'))
      const amount = dialog.getByLabelText('Amount (VND)')
      const save = dialog.getByRole('button', { name: 'Save' })
      await user.type(amount, '350000')
      await user.click(save)
      await dialog.findByRole('alert')
      expect(close).not.toHaveBeenCalled()
      expect(created.size).toBe(reachedServer ? 1 : 0)
      if (editedAmount) {
        await user.clear(amount)
        await user.type(amount, '420000')
      }
      await user.click(save)
      await waitFor(() => {
        expect(close).toHaveBeenCalledWith(false)
      })
      expect(posts).toHaveLength(2)
      expect(posts[0]?.key).toBeTruthy()
      expect(posts[1]).toEqual(posts[0])
      expect(created.size).toBe(1)
      if (editedAmount) {
        expect(update).toHaveBeenCalledExactlyOnceWith({ amount: '420000' })
      } else {
        expect(update).not.toHaveBeenCalled()
      }
    }
  )

  it('shows the default account and reveals a collapsed field when validation fails', async () => {
    const posted = vi.fn()
    server.use(
      ...transactionDependencies(),
      http.post(`${api}/transactions`, async ({ request }) => {
        posted(await request.json())
        return transactionValidationError('Description is too long.', {
          description: ['Description is too long.'],
        })
      })
    )

    const { user } = renderWithRouter(
      <TransactionDialog ledger={financeLedger} open onOpenChange={vi.fn()} />
    )
    const dialog = await screen.findByRole('dialog', { name: 'Add expense' })
    const details = within(dialog).getByRole('button', { name: 'More details' })
    expect(await within(details).findByText(/^Cash box · /)).toBeVisible()
    expect(details).toHaveAttribute('aria-expanded', 'false')

    await user.type(within(dialog).getByLabelText('Amount (VND)'), '350000')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await within(dialog).findByText('Description is too long.')).toBeVisible()
    expect(details).toHaveAttribute('aria-expanded', 'true')
    expect(within(dialog).getByLabelText('Description')).toHaveFocus()
    expect(posted).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'expense', account_id: cashAccount.id, amount: '350000' })
    )
  })

  it('shows the translated amount error when the API rejects currency precision', async () => {
    server.use(
      ...transactionDependencies(),
      http.post(`${api}/transactions`, () =>
        transactionValidationError('Amount supports at most 0 decimal places.')
      )
    )

    const { user } = renderWithRouter(
      <TransactionDialog ledger={financeLedger} open onOpenChange={vi.fn()} />
    )
    const dialog = await screen.findByRole('dialog', { name: 'Add expense' })
    const amount = within(dialog).getByLabelText('Amount (VND)')
    await user.type(amount, '125.50')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(
      await within(dialog).findByText('Enter a positive amount with no more than 0 decimal places.')
    ).toBeVisible()
    expect(amount).toHaveFocus()
    expect(within(dialog).getByRole('button', { name: 'More details' })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  it('retries a rejected receipt without creating another transaction', async () => {
    const create = vi.fn()
    const upload = vi.fn()
    let finishUpload!: () => void
    const pendingUpload = new Promise<void>((resolve) => {
      finishUpload = resolve
    })
    server.use(
      ...transactionDependencies(),
      http.post(`${api}/transactions`, () => {
        create()
        return HttpResponse.json({ success: true, data: veterinaryTransaction }, { status: 201 })
      }),
      http.post(`${api}/transactions/31/receipt`, async () => {
        upload()
        if (upload.mock.calls.length === 1) {
          await pendingUpload
          return transactionValidationError('Choose a smaller file.', {
            receipt: ['Choose a smaller file.'],
          })
        }
        return HttpResponse.json(
          { success: true, data: { id: 14, file_name: 'receipt.pdf' } },
          { status: 201 }
        )
      })
    )

    server.use(
      ledgerList,
      http.get(`${api}/transactions`, () =>
        HttpResponse.json({ success: true, data: transactionPage([]) })
      )
    )
    const { user } = renderFinanceTransactions()
    await user.click(await screen.findByRole('button', { name: 'Add expense' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Amount (VND)'), '350000')
    const details = await within(dialog).findByRole('button', { name: /More details/ })
    await user.click(details)
    const receipt = within(dialog).getByLabelText('Receipt or photo')
    const file = new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' })
    await user.upload(receipt, file)
    await user.click(details)
    const save = within(dialog).getByRole('button', { name: 'Save' })
    await user.click(save)

    try {
      await waitFor(() => {
        expect(upload).toHaveBeenCalledOnce()
      })
      expect(receipt.closest('[inert]')).not.toBeNull()
      expect(save).toBeDisabled()
    } finally {
      finishUpload()
    }

    expect(await within(dialog).findByText('Choose a smaller file.')).toBeVisible()
    expect(within(dialog).getByText('Transaction saved. Receipt upload failed.')).toBeVisible()
    expect(within(dialog).getByLabelText('Receipt or photo')).toHaveFocus()
    expect(receipt).toHaveProperty('files.0', file)

    try {
      act(() => {
        onlineManager.setOnline(false)
      })
      expect(within(dialog).getByText('Connection lost')).toBeVisible()
      expect(save).toBeDisabled()
      expect(receipt).toHaveProperty('files.0', file)
      expect(upload).toHaveBeenCalledOnce()
    } finally {
      act(() => {
        onlineManager.setOnline(true)
      })
    }

    await user.click(save)
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(create).toHaveBeenCalledOnce()
    expect(upload).toHaveBeenCalledTimes(2)
  })
})

describe('Initial transaction loading', () => {
  it('shows that uncached pet finances are unavailable offline', () => {
    onlineManager.setOnline(false)
    try {
      renderWithRouter(<PetFinanceSection petId={41} />)

      expect(screen.getByText(/this page is not available offline/i)).toBeInTheDocument()
      expect(screen.queryByText('No transactions yet.')).not.toBeInTheDocument()
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it.each(['ledger', 'pet'] as const)(
    'waits for the %s results before showing the empty state',
    async (scope) => {
      const url =
        scope === 'ledger'
          ? `${api}/transactions`
          : 'http://localhost:3000/api/pets/41/finance-transactions'
      server.use(
        ...transactionDependencies(),
        http.get('http://localhost:3000/api/ledgers', () =>
          HttpResponse.json({ data: [financeLedger] })
        ),
        http.get(url, async () => {
          await delay(80)
          return HttpResponse.json({ success: true, data: transactionPage([]) })
        })
      )

      renderWithRouter(
        scope === 'ledger' ? (
          <TransactionsPanel ledger={financeLedger} onEdit={vi.fn()} />
        ) : (
          <PetFinanceSection petId={41} />
        )
      )
      expect(screen.getByRole('group', { name: 'Loading...', busy: true })).toBeInTheDocument()
      expect(screen.queryByText('No transactions yet.')).not.toBeInTheDocument()
      expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    }
  )
})

describe('AccountsPanel', () => {
  it('lists, creates, and archives accounts', async () => {
    let accounts = [cashAccount]
    const archiveRequest = vi.fn()
    server.use(
      http.get(`${api}/accounts`, () => HttpResponse.json({ data: accounts })),
      http.post(`${api}/accounts`, async ({ request }) => {
        const body = (await request.json()) as { name: string }
        const created = { ...cashAccount, id: 12, name: body.name, income_minor: 0 }
        accounts = [...accounts, created]
        return HttpResponse.json({ data: created }, { status: 201 })
      }),
      http.post(`${api}/accounts/11/archive`, () => {
        archiveRequest()
        accounts = accounts.map((account) =>
          account.id === 11 ? { ...account, archived_at: '2026-07-16T00:00:00Z' } : account
        )
        return HttpResponse.json({ data: accounts[0] })
      })
    )

    const { user } = renderWithRouter(<AccountsPanel ledger={financeLedger} />)
    expect(await screen.findByText('Cash box')).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText('Account name'), 'Bank account')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('Bank account')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Archive' })[0]!)
    await waitFor(() => {
      expect(archiveRequest).toHaveBeenCalledOnce()
    })
    expect(await screen.findByText('Cash box')).toHaveClass('line-through')
  })
})

describe('CategoriesPanel', () => {
  it('lists and creates a category', async () => {
    let categories = [veterinaryCategory]
    let submitted: Record<string, unknown> | undefined
    server.use(
      http.get(`${api}/categories`, () => HttpResponse.json({ data: categories })),
      http.post(`${api}/categories`, async ({ request }) => {
        submitted = (await request.json()) as Record<string, unknown>
        const created = {
          ...veterinaryCategory,
          id: 22,
          name: String(submitted.name),
          applies_to: submitted.applies_to as 'expense',
        }
        categories = [...categories, created]
        return HttpResponse.json({ data: created }, { status: 201 })
      })
    )

    const { user } = renderWithRouter(<CategoriesPanel ledger={financeLedger} />)
    expect(await screen.findByText('Veterinary care')).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText('Category name'), 'Food')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('Food')).toBeInTheDocument()
    expect(submitted).toEqual({ name: 'Food', applies_to: 'expense' })
  })
})

describe('Figures', () => {
  it.each([
    ['its share', 780_000, 260_000, '₫260,000', 'Share of ₫780,000'],
    ['the whole of a split too small to divide', 1, 1, '₫1', 'Share of ₫1'],
  ])('shows the pet %s, even from an archived ledger', async (_case, total, share, shown, note) => {
    server.use(
      // An archived ledger is missing from this list, so the row cannot rely on it.
      http.get('http://localhost:3000/api/ledgers', () =>
        HttpResponse.json({ success: true, data: [], message: '' })
      ),
      http.get('http://localhost:3000/api/pets/41/finance-transactions', () =>
        HttpResponse.json({
          success: true,
          data: {
            items: [
              {
                ...veterinaryTransaction,
                amount_minor: total,
                pet_share_minor: share,
                currency: financeLedger.currency,
                pets: [41, 42, 43].map((id) => ({ id, name: 'Miso', name_snapshot: 'Miso' })),
              },
            ],
            current_page: 1,
            last_page: 1,
            total: 1,
          },
          message: '',
        })
      )
    )

    renderWithRouter(<PetFinanceSection petId={41} />)

    expect(await screen.findByText(shown)).toBeInTheDocument()
    expect(screen.getByText(note)).toBeInTheDocument()
  })

  it('says which period each overview figure covers', async () => {
    const lastMonth = startOfMonth(subMonths(new Date(), 1))
    server.use(
      http.get(`${api}/dashboard`, () =>
        HttpResponse.json({
          success: true,
          message: '',
          data: {
            current_month: { income: 0, expense: 0, net_activity: 0 },
            previous_month: { income: 0, expense: 350_000 },
            accounts: [cashAccount],
            recent_transactions: [veterinaryTransaction],
            spending_by_category: [],
            spending_by_pet: [],
            income_by_category: [],
            monthly_trend: [{ month: format(lastMonth, 'yyyy-MM'), income: 0, expense: 350_000 }],
          },
        })
      )
    )

    renderWithRouter(<OverviewPanel ledger={financeLedger} />)

    expect(await screen.findAllByText('Nothing recorded this month.')).toHaveLength(3)
    expect(screen.queryByText('No transactions yet.')).not.toBeInTheDocument()
    expect(screen.getByText('All time')).toBeInTheDocument()
    expect(
      screen.getByRole('row', { name: `${format(lastMonth, 'MMM yyyy')} ₫0 ₫350,000` })
    ).toBeInTheDocument()
  })
})
