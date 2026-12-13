import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vite-plus/test'
import { mockPet } from '@/testing/mocks/data/pets'
import { PetProfilePhoto } from './PetProfilePhoto'

vi.mock('embla-carousel-react', () => {
  let selected = 0
  const listeners = new Set<(api: unknown) => void>()
  const api = {
    selectedScrollSnap: () => selected,
    canScrollPrev: () => selected > 0,
    canScrollNext: () => selected === 0,
    scrollNext() {
      selected = 1
      for (const listener of listeners) listener(api)
    },
    on(event: string, listener: (api: unknown) => void) {
      if (event === 'select') listeners.add(listener)
      return api
    },
    off(event: string, listener: (api: unknown) => void) {
      if (event === 'select') listeners.delete(listener)
      return api
    },
  }

  return { default: () => [undefined, api] }
})

it('exposes only the selected gallery button and moves focus when the photo changes', async () => {
  const user = userEvent.setup()
  const onOpenGallery = vi.fn()
  const { container } = render(
    <PetProfilePhoto
      pet={{
        ...mockPet,
        photos: [
          { id: 1, url: '/first.jpg', is_primary: true },
          { id: 2, url: '/second.jpg', is_primary: false },
        ],
      }}
      onOpenGallery={onOpenGallery}
    />
  )

  const name = `View photos of ${mockPet.name}`
  const first = screen.getByRole('button', { name })
  await user.click(first)
  expect(onOpenGallery).toHaveBeenLastCalledWith(0, first)

  const hiddenOnFocus: boolean[] = []
  container.addEventListener(
    'focusin',
    ({ target }) => {
      if (target instanceof HTMLElement) {
        hiddenOnFocus.push(Boolean(target.closest('[aria-hidden="true"]')))
      }
    },
    { once: true }
  )
  await user.keyboard('{ArrowRight}')

  const second = screen.getByRole('button', { name })
  expect(second).toHaveFocus()
  expect(hiddenOnFocus).toEqual([false])
  await user.click(second)
  expect(onOpenGallery).toHaveBeenLastCalledWith(1, second)
})
