import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { HttpResponse, http } from 'msw'
import { useLocation } from 'react-router-dom'
import { act, renderWithRouter, screen, testQueryClient, waitFor, within } from '@/testing'
import { server } from '@/testing/mocks/server'
import FinancePage from './FinancePage'
import {
  cashAccount,
  financeLedger as ledger,
  transactionPage,
  veterinaryCategory,
} from './finance-test-fixtures'

function LocationPath() {
  return <output data-testid="location-path">{useLocation().pathname}</output>
}

const financeRoute = (page: React.ReactElement) => [
  { path: '/finance/:ledgerId?/:area?', element: page },
]

describe('FinancePage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('shows onboarding without creating a default Ledger', async () => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        return HttpResponse.json({ data: archived ? [] : [] })
      })
    )
    renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(<FinancePage />),
    })
    expect((await screen.findAllByText('Start using finances')).length).toBeGreaterThan(0)
  })

  it('keeps archived ledgers reachable when there are no active ledgers', async () => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        return HttpResponse.json({ success: true, data: archived ? [ledger] : [] })
      })
    )
    renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(<FinancePage />),
    })

    expect(await screen.findByRole('heading', { name: 'Finances', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Archived (1)', level: 2 })).toBeInTheDocument()
    expect(screen.getByText(/Catarchy Rescue/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument()
    expect(screen.queryByText('Start using finances')).not.toBeInTheDocument()
  })

  it('keeps a ledger draft while a failed archive list retries', async () => {
    let retryArchive = false
    let completeRetry = () => {}
    const archiveRetry = new Promise<void>((resolve) => {
      completeRetry = resolve
    })
    server.use(
      http.get('http://localhost:3000/api/ledgers', async ({ request }) => {
        if (!new URL(request.url).searchParams.has('archived')) {
          return HttpResponse.json({ success: true, data: [] })
        }
        if (!retryArchive) {
          return HttpResponse.json(
            { success: false, data: null, message: 'Server error', error: 'Server error' },
            { status: 500 }
          )
        }
        await archiveRetry
        return HttpResponse.json({ success: true, data: [] })
      })
    )
    const { user } = renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(<FinancePage />),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.queryByText('Start using finances')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create a new finance space' }))
    const setup = within(await screen.findByRole('dialog', { name: 'Set up finances' }))
    const title = setup.getByRole('textbox', { name: 'Title' })
    await user.clear(title)
    await user.type(title, 'Rescue care')

    retryArchive = true
    act(() => {
      void testQueryClient.refetchQueries({ queryKey: ['finance', 'ledgers', true] })
    })
    try {
      await screen.findByTestId('loading-spinner')
      expect(title).toBeInTheDocument()
      expect(title).toHaveValue('Rescue care')
    } finally {
      completeRetry()
    }

    await waitFor(() => {
      expect(screen.queryByTestId('loading-spinner')).not.toBeInTheDocument()
    })
    expect(setup.getByRole('textbox', { name: 'Title' })).toHaveValue('Rescue care')
  })

  it('offers ledger setup and archived ledgers if the active list fails on entry', async () => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) =>
        new URL(request.url).searchParams.has('archived')
          ? HttpResponse.json({ success: true, data: [ledger] })
          : HttpResponse.json(
              { success: false, data: null, message: 'Server error', error: 'Server error' },
              { status: 500 }
            )
      )
    )
    renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(<FinancePage />),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
    expect(await screen.findByRole('heading', { name: 'Archived (1)', level: 2 })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Restore' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Create a new finance space' })).toBeVisible()
  })

  it('keeps ledger setup open when refreshing the active list fails', async () => {
    let activeListFailed = false
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        if (!archived && activeListFailed) {
          return HttpResponse.json(
            { success: false, data: null, message: 'Server error', error: 'Server error' },
            { status: 500 }
          )
        }
        return HttpResponse.json({ success: true, data: [] })
      })
    )
    const { user } = renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(<FinancePage />),
    })

    await user.click(await screen.findByRole('button', { name: 'Start using finances' }))
    const setup = await screen.findByRole('dialog', { name: 'Set up finances' })

    activeListFailed = true
    await act(async () => {
      await testQueryClient.refetchQueries({ queryKey: ['finance', 'ledgers', false] })
    })

    expect(await screen.findByText('Something went wrong. Please try again.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Set up finances' })).toBe(setup)
  })

  it('opens a new ledger despite a list error and resets setup for the next ledger', async () => {
    const usd = { code: 'USD', name: 'US Dollar', symbol: '$', minor_units: 2 }
    const createdLedger = {
      ...ledger,
      title: 'Rescue supplies',
      currency_code: usd.code,
      currency: usd,
    }
    let activeListFailed = true
    let archived = false
    let creationCount = 0
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        if (new URL(request.url).searchParams.has('archived')) {
          return HttpResponse.json({ success: true, data: archived ? [createdLedger] : [] })
        }
        if (activeListFailed) {
          return HttpResponse.json(
            { success: false, data: null, message: 'Server error', error: 'Server error' },
            { status: 500 }
          )
        }
        return HttpResponse.json({ success: true, data: archived ? [] : [createdLedger] })
      }),
      http.get('http://localhost:3000/api/currencies', () =>
        HttpResponse.json({ success: true, data: [ledger.currency, usd] })
      ),
      http.post('http://localhost:3000/api/ledgers', async ({ request }) => {
        creationCount++
        expect(await request.json()).toEqual({ title: createdLedger.title, currency_code: 'USD' })
        return HttpResponse.json({ success: true, data: createdLedger }, { status: 201 })
      }),
      http.get('http://localhost:3000/api/ledgers/7/dashboard', () =>
        HttpResponse.json({ success: false, data: null }, { status: 500 })
      ),
      http.get('http://localhost:3000/api/ledgers/7/transactions', () =>
        HttpResponse.json({ success: true, data: transactionPage([]) })
      )
    )
    const { user } = renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(<FinancePage />),
    })

    await user.click(await screen.findByRole('button', { name: 'Create a new finance space' }))
    const setup = within(await screen.findByRole('dialog', { name: 'Set up finances' }))
    const title = setup.getByRole('textbox', { name: 'Title' })
    await user.clear(title)
    await user.type(title, createdLedger.title)
    await user.click(setup.getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: /USD/ }))
    await user.click(setup.getByRole('button', { name: /^Create$/ }))

    expect(
      await screen.findByRole('heading', { name: createdLedger.title, level: 1 })
    ).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    activeListFailed = false
    await user.click(screen.getByRole('button', { name: /^Try again$/ }))
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(creationCount).toBe(1)

    archived = true
    await act(async () => {
      await testQueryClient.invalidateQueries({ queryKey: ['finance', 'ledgers'] })
    })
    await user.click(await screen.findByRole('button', { name: 'Create a new finance space' }))
    const newSetup = within(await screen.findByRole('dialog', { name: 'Set up finances' }))
    expect(newSetup.getByRole('textbox', { name: 'Title' })).toHaveValue('My finances')
    expect(newSetup.getByRole('combobox')).toHaveTextContent('VND')
  })

  it('reopens the last used ledger, and the first one when that is gone', async () => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        return HttpResponse.json({
          data: archived ? [] : [ledger, { ...ledger, id: 8, title: 'Second ledger' }],
        })
      })
    )
    const page = (
      <>
        <FinancePage />
        <LocationPath />
      </>
    )
    const open = (route: string) => renderWithRouter(page, { route, routes: financeRoute(page) })

    const visit = open('/finance/8/accounts')
    expect(await screen.findByText('Second ledger')).toBeInTheDocument()
    visit.unmount()

    const returning = open('/finance')
    await waitFor(() => {
      expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/8/overview')
    })
    returning.unmount()

    localStorage.setItem('finance-last-ledger', '999')
    open('/finance')
    await waitFor(() => {
      expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/7/overview')
    })
  })

  it('shows dashboard activity and the complete workspace navigation', async () => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        return HttpResponse.json({ data: archived ? [] : [ledger] })
      }),
      http.get('http://localhost:3000/api/ledgers/7/dashboard', () =>
        HttpResponse.json({
          data: {
            current_month: { income: 2000000, expense: 500000, net_activity: 1500000 },
            previous_month: { income: 1000000, expense: 400000 },
            accounts: [
              {
                ...cashAccount,
                name: 'Cash',
              },
            ],
            recent_transactions: [],
            spending_by_category: [],
            spending_by_pet: [],
            income_by_category: [],
            monthly_trend: [],
          },
        })
      ),
      http.get('http://localhost:3000/api/ledgers/7/transactions', () =>
        HttpResponse.json({ data: transactionPage([]) })
      ),
      http.get('http://localhost:3000/api/ledgers/7/accounts', () =>
        HttpResponse.json({ data: [cashAccount] })
      ),
      http.get('http://localhost:3000/api/ledgers/7/categories', () =>
        HttpResponse.json({ data: [veterinaryCategory] })
      ),
      http.get('http://localhost:3000/api/ledgers/7/pets', () => HttpResponse.json({ data: [] })),
      http.get('http://localhost:3000/api/ledgers/7/members', () => HttpResponse.json({ data: [] }))
    )
    const { user } = renderWithRouter(<FinancePage />, {
      route: '/finance',
      routes: financeRoute(
        <>
          <FinancePage />
          <LocationPath />
        </>
      ),
    })
    await waitFor(() => {
      expect(screen.getByText('Catarchy Rescue')).toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: 'Catarchy Rescue' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Finances' })).not.toBeInTheDocument()
    expect(screen.queryByText('Create another')).not.toBeInTheDocument()
    expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/7/overview')
    expect(screen.getByRole('tab', { name: 'Transactions' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pets' })).toBeInTheDocument()
    expect(await screen.findByText('Activity by account')).toBeInTheDocument()
    expect(screen.getByText('Cash')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add income' }))
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByRole('combobox')[0]).toHaveTextContent('Income')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'Add expense' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByRole('combobox')[0]).toHaveTextContent('Expense')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('tab', { name: 'Transactions' }))
    expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/7/transactions')
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Accounts' }))
    expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/7/accounts')
    expect(await screen.findByPlaceholderText('Account name')).toBeInTheDocument()
    expect(await screen.findByText('Cash box')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Categories' }))
    expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/7/categories')
    expect(await screen.findByPlaceholderText('Category name')).toBeInTheDocument()
    expect(await screen.findByText('Veterinary care')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Settings' }))
    expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/7/settings')
    expect(await screen.findByText('Global settings')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Create a new (ledger|finance space)/ })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Permanently delete unused finances' })
    ).not.toBeInTheDocument()
  })

  it('only shows permanent deletion for an unused Ledger', async () => {
    const unusedLedger = { ...ledger, pet_count: 0, can_delete: true }
    let deleted = false
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        return HttpResponse.json({ data: archived || deleted ? [] : [unusedLedger] })
      }),
      http.delete('http://localhost:3000/api/ledgers/7', () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user } = renderWithRouter(<FinancePage />, {
      route: '/finance/7/settings',
      routes: financeRoute(<FinancePage />),
    })

    await user.click(
      await screen.findByRole('button', { name: 'Permanently delete unused finances' })
    )
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Permanently delete unused finances' })
    )

    expect((await screen.findAllByText('Start using finances')).length).toBeGreaterThan(0)
  })

  it('switches ledgers from the title chevron menu', async () => {
    const secondLedger = { ...ledger, id: 8, title: 'Foster Home' }
    server.use(
      http.get('http://localhost:3000/api/ledgers', ({ request }) => {
        const archived = new URL(request.url).searchParams.has('archived')
        return HttpResponse.json({ data: archived ? [] : [ledger, secondLedger] })
      })
    )
    const { user } = renderWithRouter(<FinancePage />, {
      route: '/finance/7/overview',
      routes: financeRoute(
        <>
          <FinancePage />
          <LocationPath />
        </>
      ),
    })

    await user.click(
      await screen.findByRole('button', {
        name: /(Choose|Select) (finances|finance space)/,
      })
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Foster Home' }))
    expect(screen.getByTestId('location-path')).toHaveTextContent('/finance/8/overview')
  })
})
