import { useMemo, useState } from 'react'
import { customInstance } from '@/api/orval-mutator'
import { generateQueueId } from '@/offline/queue-core'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  getGetHabitsHabitHeatmapQueryKey,
  getGetHabitsHabitHeatmapQueryOptions,
  getGetHabitsQueryKey,
  useGetHabits,
  usePostHabits,
} from '@/api/generated/habits/habits'
import { useGetMyPetsSections } from '@/api/generated/pets/pets'
import type { Habit, HabitDaySummary, HabitPetSummary, PostHabitsBody } from '@/api/generated/model'
import { HabitDayDialog } from '@/components/habits/HabitDayDialog'
import { HabitFormDialog } from '@/components/habits/HabitFormDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConnectionLostState } from '@/components/ui/ConnectionLostState'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { PageContainer, PageHeader } from '@/components/layout/PageLayout'
import { PageEmptyState } from '@/components/layout/PageEmptyState'
import { getHabitDateKey } from '@/lib/habit-timezone'
import { cn } from '@/lib/utils'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { format, subDays } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/i18n-toast'
import { ListChecks, PlusCircle } from 'lucide-react'
import { OfflineSyncMarker } from '@/components/offline/OfflineSyncMarker'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { useOfflineOperationsSnapshot } from '@/hooks/use-offline-operation-markers'
import { buildHabitDayMarkerMap, projectHabitHeatmapDays } from '@/offline/projections'
import type { OfflineEntityMarker } from '@/offline/projections'

const RECENT_DAYS_COUNT = 4
const HABIT_GRID_COLUMNS =
  'grid grid-cols-[minmax(112px,1fr)_repeat(4,minmax(0,44px))] gap-2 md:grid-cols-[minmax(240px,1fr)_repeat(4,88px)] md:gap-4'
const HABIT_ROW = 'items-center border-b border-border/60 px-3 py-3 last:border-b-0 md:px-6 md:py-5'

function HabitValueSkeleton() {
  return <Skeleton className="mx-auto h-6 w-6 md:h-8 md:w-10" />
}

function formatDisplayValue(day: HabitDaySummary | undefined) {
  if (!day?.entry_count || day.display_value === null || day.display_value === undefined) {
    return null
  }

  const value = day.display_value
  if (!Number.isFinite(value)) {
    return null
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function getTrackingTypeLabel(t: ReturnType<typeof useTranslation>['t'], habit: Habit) {
  const base = t(`types.${habit.value_type ?? 'yes_no'}`)

  if (habit.value_type !== 'integer_scale') {
    return base
  }

  return `${base} (${String(habit.scale_min ?? 1)}-${String(habit.scale_max ?? 10)})`
}

export default function HabitsPage() {
  const { t, i18n } = useTranslation(['habits', 'common'])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { key } = useLocation()
  const [createKey, setCreateKey] = useState<string | null>(null)
  const [dayDialogHabit, setDayDialogHabit] = useState<Habit | null>(null)
  const [dayDialogDate, setDayDialogDate] = useState<string | null>(null)
  if (useInputsChanged([key])) {
    setCreateKey(null)
    setDayDialogHabit(null)
    setDayDialogDate(null)
  }
  const { data: habits, isPending, isError } = useGetHabits()
  const isOnline = useNetworkStatus()
  const { data: myPetsSections } = useGetMyPetsSections(undefined, {
    query: { enabled: createKey !== null, staleTime: 0 },
  })
  const createHabit = usePostHabits({
    mutation: {
      // The generated POST does not take headers. One key belongs to one open draft.
      mutationFn: ({ data }) =>
        customInstance<Habit>({
          url: '/habits',
          method: 'POST',
          data,
          headers: { 'Idempotency-Key': createKey },
        }),
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: getGetHabitsQueryKey(),
        })
        toast.success('habits:messages.created')
      },
    },
  })

  const ownedPets = useMemo<HabitPetSummary[]>(
    () =>
      (myPetsSections?.owned ?? []).map((pet) => ({
        id: pet.id,
        name: pet.name,
        photo_url: pet.photo_url,
      })),
    [myPetsSections]
  )

  const activeHabits = useMemo(() => (habits ?? []).filter((habit) => !habit.archived_at), [habits])
  const archivedHabits = useMemo(
    () => (habits ?? []).filter((habit) => Boolean(habit.archived_at)),
    [habits]
  )
  const [today] = useState(() => new Date())
  const recentDays = useMemo(
    () => Array.from({ length: RECENT_DAYS_COUNT }, (_, index) => subDays(today, index)),
    [today]
  )
  const locale = i18n.resolvedLanguage ?? i18n.language
  const offlineOperations = useOfflineOperationsSnapshot()

  const activeHabitActivityQueries = useQueries({
    queries: activeHabits.map((habit) =>
      getGetHabitsHabitHeatmapQueryOptions(
        habit.id ?? 0,
        { end_date: getHabitDateKey(today, habit.timezone), weeks: 1 },
        { query: { enabled: Boolean(habit.id) } }
      )
    ),
  })

  const activityByHabitId = useMemo(() => {
    return new Map(
      activeHabits.map((habit, index) => {
        const habitId = habit.id ?? 0
        const serverDays = activeHabitActivityQueries[index]?.data ?? []
        const projectedDays = projectHabitHeatmapDays(serverDays, offlineOperations, habit)

        return [habitId, new Map(projectedDays.map((day) => [day.date ?? '', day]))] as const
      })
    )
  }, [activeHabitActivityQueries, activeHabits, offlineOperations])

  const dayMarkersByHabitId = useMemo(() => {
    return new Map<number, Map<string, OfflineEntityMarker>>(
      activeHabits.map((habit) => [
        habit.id ?? 0,
        buildHabitDayMarkerMap(habit.id ?? 0, offlineOperations),
      ])
    )
  }, [activeHabits, offlineOperations])

  const listUnavailable = !habits?.length && (!isOnline || isError)
  const openCreate = () => {
    setCreateKey(generateQueueId())
  }

  return (
    <PageContainer className="space-y-8">
      {listUnavailable &&
        (isOnline ? (
          <p role="alert" className="text-destructive">
            {t('common:errors.generic')}
          </p>
        ) : (
          <ConnectionLostState />
        ))}

      {!!habits?.length && (
        <PageHeader
          className="flex-row flex-wrap items-center sm:items-center [&>div:last-child]:ms-auto [&>div:last-child]:max-w-full"
          title={t('title')}
          actions={
            <Button
              className="h-auto min-h-9 max-w-full whitespace-normal py-1.5"
              onClick={openCreate}
            >
              <PlusCircle className="mr-2 h-4 w-4" />
              {t('addHabit')}
            </Button>
          }
        />
      )}

      {!listUnavailable && habits?.length === 0 && (
        <PageEmptyState
          icon={ListChecks}
          title={t('empty.title')}
          description={t('empty.description')}
          action={<Button onClick={openCreate}>{t('addHabit')}</Button>}
        />
      )}

      {!listUnavailable && (isPending || activeHabits.length > 0) && (
        <Card className="py-0">
          <CardHeader className="border-b border-border/60 py-3 md:py-5">
            <div className={cn(HABIT_GRID_COLUMNS, 'items-end')}>
              <div aria-hidden="true" />
              {recentDays.map((date) => (
                <div key={date.toISOString()} className="text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground md:text-xs md:tracking-[0.18em]">
                    {new Intl.DateTimeFormat(locale, { weekday: 'short' })
                      .format(date)
                      .replace('.', '')
                      .toUpperCase()}
                  </div>
                  <div className="mt-1 text-base font-semibold leading-none md:text-xl">
                    {format(date, 'd')}
                  </div>
                </div>
              ))}
            </div>
          </CardHeader>
          <CardContent className="px-0">
            {isPending && (
              <SkeletonRegion label={t('loading')}>
                {Array.from({ length: 3 }, (_, index) => (
                  <div key={index} className={cn(HABIT_GRID_COLUMNS, HABIT_ROW)}>
                    <div className="space-y-2">
                      <Skeleton className="h-5 w-3/4 max-w-40 md:h-6" />
                      <Skeleton className="hidden h-3 w-1/2 max-w-28 md:block" />
                    </div>
                    {recentDays.map((date) => (
                      <div
                        key={date.toISOString()}
                        className="flex min-h-14 items-center md:min-h-20"
                      >
                        <HabitValueSkeleton />
                      </div>
                    ))}
                  </div>
                ))}
              </SkeletonRegion>
            )}
            <div>
              {activeHabits.map((habit, index) => {
                const habitId = habit.id ?? 0
                const activity =
                  activityByHabitId.get(habitId) ?? new Map<string, HabitDaySummary>()
                const dayMarkers =
                  dayMarkersByHabitId.get(habitId) ?? new Map<string, OfflineEntityMarker>()
                const activityLoading = activeHabitActivityQueries[index]?.isLoading
                const canTrackHabit = (habit.pet_count ?? 0) > 0

                return (
                  <div
                    key={habit.id}
                    className={cn(
                      HABIT_GRID_COLUMNS,
                      HABIT_ROW,
                      'transition-colors hover:bg-muted/30'
                    )}
                  >
                    <div className="min-w-0">
                      <Link
                        className="block truncate text-base font-medium text-primary hover:underline md:text-2xl"
                        to={`/habits/${String(habit.id ?? '')}`}
                      >
                        {habit.name}
                      </Link>
                      <div className="mt-2 hidden flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground md:flex">
                        <span>{getTrackingTypeLabel(t, habit)}</span>
                        <span>
                          {t('card.petCount', {
                            count: habit.pet_count ?? 0,
                          })}
                        </span>
                        <span>{habit.share_with_coowners ? t('shared') : t('private')}</span>
                      </div>
                    </div>

                    <span className="sr-only" role="status">
                      {activityLoading ? t('loading') : ''}
                    </span>
                    {recentDays.map((date) => {
                      const dateKey = getHabitDateKey(date, habit.timezone)
                      const day = activity.get(dateKey)
                      const value = formatDisplayValue(day)
                      const dayMarker = dayMarkers.get(dateKey) ?? null

                      return (
                        <button
                          key={dateKey}
                          type="button"
                          className="relative flex min-h-14 flex-col items-center justify-center rounded-md text-center transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent md:min-h-20"
                          disabled={!canTrackHabit}
                          aria-busy={activityLoading && !day?.entry_count}
                          onClick={() => {
                            setDayDialogHabit(habit)
                            setDayDialogDate(dateKey)
                          }}
                          aria-label={t('dayDialog.title', { date: dateKey })}
                        >
                          {dayMarker ? (
                            <span className="absolute right-0.5 top-0.5 md:right-1 md:top-1">
                              <OfflineSyncMarker
                                marker={dayMarker}
                                className="px-1 py-0 text-[8px] md:text-[9px]"
                              />
                            </span>
                          ) : null}
                          {activityLoading && !day?.entry_count ? (
                            <HabitValueSkeleton />
                          ) : habit.value_type === 'yes_no' ? (
                            // "3/5" pets done; a bare "3" read like a score.
                            <div className="text-2xl font-semibold leading-none tabular-nums md:text-4xl">
                              {day?.entry_count ? (
                                <>
                                  <span>{day.display_value ?? 0}</span>
                                  <span className="text-sm font-medium text-muted-foreground md:text-xl">
                                    /{day.visible_pet_count ?? habit.pet_count ?? 0}
                                  </span>
                                </>
                              ) : (
                                '-'
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="text-2xl font-semibold leading-none md:text-4xl">
                                {value ?? '-'}
                              </div>
                              <div
                                className={cn(
                                  'mt-1 text-[10px] text-muted-foreground md:text-sm',
                                  value === null && 'opacity-50'
                                )}
                              >
                                {t('list.scaleValue')}
                              </div>
                            </>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {archivedHabits.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold">{t('archived')}</h2>
          </div>
          <div className="grid gap-4">
            {archivedHabits.map((habit) => (
              <Card key={habit.id} className="py-0 opacity-75">
                <CardContent className="py-5">
                  <Link
                    className="flex flex-wrap items-center justify-between gap-3 hover:underline"
                    to={`/habits/${String(habit.id ?? '')}`}
                  >
                    <div className="space-y-1">
                      <div className="text-lg font-medium">{habit.name}</div>
                      <div className="text-sm text-muted-foreground">
                        {t('card.petCount', { count: habit.pet_count ?? 0 })}
                      </div>
                    </div>
                    <div className="text-sm text-muted-foreground">{t('details.archived')}</div>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      <HabitFormDialog
        open={createKey !== null}
        onOpenChange={(open) => {
          if (!open) setCreateKey(null)
        }}
        ownedPets={ownedPets}
        onSubmit={async (payload) => {
          const habit = await createHabit.mutateAsync({ data: payload as PostHabitsBody })

          if (habit.id) {
            void navigate(`/habits/${String(habit.id)}`)
          }
        }}
      />

      {dayDialogHabit && dayDialogDate && (
        <HabitDayDialog
          habit={dayDialogHabit}
          date={dayDialogDate}
          open={Boolean(dayDialogDate)}
          onOpenChange={(open) => {
            if (!open) {
              setDayDialogHabit(null)
              setDayDialogDate(null)
            }
          }}
          onSaved={() => {
            if (!dayDialogHabit.id) {
              return
            }

            void queryClient.invalidateQueries({
              queryKey: getGetHabitsHabitHeatmapQueryKey(dayDialogHabit.id, {
                end_date: getHabitDateKey(today, dayDialogHabit.timezone),
                weeks: 1,
              }),
            })
          }}
        />
      )}
    </PageContainer>
  )
}
