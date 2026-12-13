import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { Dialog, DialogContent, DialogTitle } from './dialog'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

function Picker({ name }: { name: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger>{name}</PopoverTrigger>
      <PopoverContent>
        <input aria-label={`Search ${name}`} />
        <button
          type="button"
          onClick={() => {
            setOpen(false)
          }}
        >
          Pick {name}
        </button>
      </PopoverContent>
    </Popover>
  )
}

const trigger = (name: string) => screen.getByRole('button', { name })

/** Radix hands focus back on a timer after the popover unmounts. */
const letFocusSettle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

describe('Popover focus on close', () => {
  it('keeps a second popover open when the first one finishes closing', async () => {
    render(
      <>
        <Picker name="country" />
        <Picker name="city" />
      </>
    )
    fireEvent.click(trigger('country'))
    await waitFor(() => {
      expect(screen.getByLabelText('Search country')).toHaveFocus()
    })

    // No await between these: the second click lands before focus is handed back.
    fireEvent.click(trigger('Pick country'))
    expect(screen.queryByLabelText('Search country')).toBeNull()
    fireEvent.click(trigger('city'))
    expect(screen.getByLabelText('Search city')).toHaveFocus()
    await letFocusSettle()

    expect(screen.getByLabelText('Search city')).toHaveFocus()
  })

  it.each([
    [
      'Escape',
      () => {
        fireEvent.keyDown(screen.getByLabelText('Search country'), { key: 'Escape' })
      },
    ],
    [
      'a choice',
      () => {
        fireEvent.click(trigger('Pick country'))
      },
    ],
  ])('returns focus to the trigger after %s', async (_, close) => {
    render(<Picker name="country" />)
    fireEvent.click(trigger('country'))
    await waitFor(() => {
      expect(screen.getByLabelText('Search country')).toHaveFocus()
    })

    close()
    await letFocusSettle()

    expect(screen.queryByLabelText('Search country')).toBeNull()
    expect(trigger('country')).toHaveFocus()
  })

  it('returns focus to the trigger inside a dialog that traps focus', async () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Add pet</DialogTitle>
          <Picker name="country" />
        </DialogContent>
      </Dialog>
    )
    fireEvent.click(trigger('country'))
    await waitFor(() => {
      expect(screen.getByLabelText('Search country')).toHaveFocus()
    })

    fireEvent.click(trigger('Pick country'))
    await letFocusSettle()

    expect(trigger('country')).toHaveFocus()
  })
})
