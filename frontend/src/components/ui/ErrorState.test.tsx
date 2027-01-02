import { expect, it } from 'vite-plus/test'
import { renderWithRouter, screen } from '@/testing'
import { ErrorState } from './ErrorState'

it('has a page heading and a retry button that says what it does', () => {
  renderWithRouter(<ErrorState error="The profile did not load." onRetry={() => undefined} />)

  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Something went wrong')
  expect(screen.getByText('The profile did not load.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})
