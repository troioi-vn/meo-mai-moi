import { useState, type ComponentProps } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'
import { Button } from './button'
import { Dialog, DialogContent, DialogTitle } from './dialog'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

function Picker({
  name,
  onCloseAutoFocus,
}: { name: string } & Pick<ComponentProps<typeof PopoverContent>, 'onCloseAutoFocus'>) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button">{name}</Button>
      </PopoverTrigger>
      <PopoverContent onCloseAutoFocus={onCloseAutoFocus}>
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

describe('Popover focus on close', () => {
  it.each([false, true])(
    'keeps focus with City when Country finishes closing (Escape: %s)',
    async (escape) => {
      const countryClosed = vi.fn()
      const cityClosed = vi.fn()
      render(
        <>
          <Picker name="country" onCloseAutoFocus={countryClosed} />
          <Picker name="city" onCloseAutoFocus={cityClosed} />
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
      const cityInput = screen.getByLabelText('Search city')
      expect(cityInput).toHaveFocus()

      if (escape) {
        fireEvent.keyDown(cityInput, { key: 'Escape' })
        expect(cityInput).not.toBeInTheDocument()
      }
      expect(countryClosed).not.toHaveBeenCalled()

      await waitFor(() => {
        expect(countryClosed).toHaveBeenCalledOnce()
        if (escape) expect(cityClosed).toHaveBeenCalledOnce()
        expect(escape ? trigger('city') : cityInput).toHaveFocus()
      })
    }
  )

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
    expect(screen.queryByLabelText('Search country')).toBeNull()
    await waitFor(() => {
      expect(trigger('country')).toHaveFocus()
    })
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
    await waitFor(() => {
      expect(trigger('country')).toHaveFocus()
    })
  })
})
