/** The time spans the charts offer. The values are saved on people's devices, so keep them. */
export const CHART_RANGES = [
  { value: '1m', labelKey: 'common:ranges.oneMonth' },
  { value: '3m', labelKey: 'common:ranges.threeMonths' },
  { value: '6m', labelKey: 'common:ranges.sixMonths' },
  { value: '1y', labelKey: 'common:ranges.oneYear' },
  { value: 'all', labelKey: 'common:ranges.all' },
] as const

export type ChartRange = (typeof CHART_RANGES)[number]['value']

export function isChartRange(value: unknown): value is ChartRange {
  return CHART_RANGES.some((range) => range.value === value)
}
