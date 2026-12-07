import { useState } from 'react'

/**
 * True on the first render and on any render where one of `inputs` differs (Object.is)
 * from the previous render, like an effect's dependency list. Lets a component adjust
 * its state during render instead of in an effect, which would paint the stale state
 * first: https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export function useInputsChanged(inputs: readonly unknown[]): boolean {
  const [previous, setPrevious] = useState<readonly unknown[] | null>(null)
  const changed =
    previous === null ||
    previous.length !== inputs.length ||
    inputs.some((input, index) => !Object.is(input, previous[index]))

  if (changed) setPrevious(inputs)

  return changed
}
