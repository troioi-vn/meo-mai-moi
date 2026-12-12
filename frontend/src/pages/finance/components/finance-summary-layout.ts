export const financeSummaryLayout = {
  card: 'data-[size=sm]:py-2 min-[360px]:data-[size=sm]:py-3 max-[360px]:[&:first-child]:mb-3',
  content:
    'space-y-1 min-[360px]:space-y-2 max-[360px]:group-data-[size=sm]/card:px-3 lg:grid lg:grid-cols-[2fr_1fr] lg:items-center lg:gap-6 lg:space-y-0',
  totals: 'grid grid-cols-2 gap-x-2 gap-y-1 min-[360px]:gap-y-2 sm:grid-cols-3 sm:items-end',
  net: 'col-span-2 min-w-0 sm:col-span-1',
  previousMonth: 'border-t pt-1 min-[360px]:pt-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4',
}
