import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, fireEvent, renderWithRouter, screen, waitFor } from '@/testing'
import { HttpResponse, delay, http } from 'msw'
import { onlineManager } from '@tanstack/react-query'
import { server } from '@/testing/mocks/server'
import { FinanceExpenseFields, type FinanceExpenseInput } from './FinanceExpenseFields'
import { MedicalRecordForm } from '@/components/pet-health/medical/MedicalRecordForm'

function Harness() {
  const [value, setValue] = useState<FinanceExpenseInput | null>(null)
  return <FinanceExpenseFields value={value} onChange={setValue} />
}

describe('FinanceExpenseFields', () => {
  beforeEach(() => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', () =>
        HttpResponse.json({
          data: [
            {
              id: 1,
              title: 'Care',
              currency_code: 'VND',
              currency: { code: 'VND', name: 'Dong', symbol: '₫', minor_units: 0 },
              group_id: null,
              sync_group_pets: false,
              archived_at: null,
              member_count: 1,
              pet_count: 0,
            },
          ],
        })
      ),
      http.get('http://localhost:3000/api/ledgers/1/accounts', () =>
        HttpResponse.json({
          data: [
            {
              id: 2,
              name: 'Cash',
              archived_at: null,
              income_minor: 0,
              expense_minor: 0,
              net_activity_minor: 0,
            },
          ],
        })
      ),
      http.get('http://localhost:3000/api/ledgers/1/categories', () =>
        HttpResponse.json({
          data: [{ id: 3, name: 'Medical', applies_to: 'expense', archived_at: null }],
        })
      )
    )
  })

  it('explains why adding an expense is unavailable offline', () => {
    onlineManager.setOnline(false)
    const { unmount } = renderWithRouter(<Harness />)
    try {
      expect(screen.getByRole('checkbox')).toBeDisabled()
      expect(screen.getByText('Connect to the internet to add an expense.')).toBeInTheDocument()
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    } finally {
      unmount()
      onlineManager.setOnline(true)
    }
  })

  it('lets a medical record be saved offline after detaching an expense', async () => {
    const submit = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    const { unmount } = renderWithRouter(
      <MedicalRecordForm allowFinanceExpense onSubmit={submit} onCancel={vi.fn()} />
    )
    const checkbox = screen.getByRole('checkbox', { name: /finance expense/i })
    fireEvent.click(checkbox)
    await screen.findByText('Cash', { selector: '[data-slot="select-value"]' })
    const save = screen.getByRole('button', { name: 'Save' })
    const form = save.closest('form')
    if (!form) throw new Error('Missing medical record form')

    act(() => {
      onlineManager.setOnline(false)
    })
    try {
      expect(save).toBeDisabled()
      expect(screen.getByText(/uncheck the finance expense option/i)).toBeInTheDocument()
      fireEvent.submit(form)
      expect(submit).not.toHaveBeenCalled()

      fireEvent.click(checkbox)
      expect(save).toBeEnabled()
      fireEvent.click(save)
      expect(submit).toHaveBeenCalledWith(expect.objectContaining({ finance_expense: null }))
    } finally {
      unmount()
      onlineManager.setOnline(true)
    }
  })

  it('waits for ledgers before showing the setup link', async () => {
    server.use(
      http.get('http://localhost:3000/api/ledgers', async () => {
        await delay(80)
        return HttpResponse.json({ data: [] })
      })
    )

    renderWithRouter(<Harness />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('group', { name: 'Loading...', busy: true })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start using finances' })).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Start using finances' })).toBeInTheDocument()
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
  })

  it('preselects the only Ledger and its starter account and category', async () => {
    renderWithRouter(<Harness />)
    fireEvent.click(await screen.findByRole('checkbox'))
    const selects = await screen.findAllByRole('combobox')
    expect(selects[0]).toHaveTextContent('Care')
    await waitFor(() => {
      expect(selects[1]).toHaveTextContent('Cash')
      expect(selects[2]).toHaveTextContent('Medical')
    })
  })
})
