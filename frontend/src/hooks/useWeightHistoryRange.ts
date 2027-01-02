import { isChartRange, type ChartRange } from '@/lib/chart-ranges'
import { usePersistedChoice } from './use-persisted-choice'

const STORAGE_KEY = 'pet-weight-history-range'
const DEFAULT_RANGE: ChartRange = 'all'

export function useWeightHistoryRange() {
  const [range, setRange] = usePersistedChoice(STORAGE_KEY, DEFAULT_RANGE, isChartRange)

  return { range, setRange }
}
