import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { isAxiosError } from 'axios'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  getGetHabitsQueryKey,
  getGetHabitsHabitHeatmapQueryKey,
  getGetHabitsHabitPetSummaryQueryKey,
  getGetHabitsHabitQueryKey,
  useDeleteHabitsHabit,
  useGetHabitsHabit,
  useGetHabitsHabitHeatmap,
  usePostHabitsHabitArchive,
  usePostHabitsHabitRestore,
  usePutHabitsHabit,
} from '@/api/generated/habits/habits'
import { useGetMyPetsSections } from '@/api/generated/pets/pets'
import type { HabitDaySummary, HabitPetSummary, PutHabitsHabitBody } from '@/api/generated/model'
import { HabitDayDialog } from '@/components/habits/HabitDayDialog'
import { HabitFormDialog } from '@/components/habits/HabitFormDialog'
import { HabitPetSummaryCard } from '@/components/habits/HabitPetSummaryCard'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { AppBreadcrumbs, PageContainer } from '@/components/layout/PageLayout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ErrorState } from '@/components/ui/ErrorState'
import { LoadingState } from '@/components/ui/LoadingState'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { dateFromHabitDateKey, getHabitDateKey } from '@/lib/habit-timezone'
import { cn } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import { addDays, addWeeks, format, startOfWeek, subWeeks } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { useInputsChanged } from '@/hooks/use-inputs-changed'
import { useGoBack } from '@/hooks/use-go-back'
import { Bell, CalendarPlus, CircleHelp, Pencil } from 'lucide-react'
import { toast } from '@/lib/i18n-toast'
import { useProjectedHabitHeatmap } from '@/hooks/use-projected-habit-heatmap'
import { useNetworkStatus } from '@/hooks/use-network-status'
import { OfflineSyncMarker } from '@/components/offline/OfflineSyncMarker'
import { useOfflineOperations } from '@/hooks/use-offline-operations'
import { buildHabitDayMarkerMap, projectHabit } from '@/offline/projections'
import {
  enqueueOperation,
  isHabitUpdatePayload,
  type OfflineOperation,
  listOperations,
  updateOperation,
} from '@/offline/operations'
import { replayHabitUpdateOperation } from '@/offline/sync/replay-habit-updates'
import { generateQueueId } from '@/offline/queue-core'

const GRID_ROWS = 7
const MAX_HEATMAP_WEEKS = 104
const MIN_VISIBLE_WEEKS = 1
const DAY_CELL_SIZE = 25
const MIN_DAY_LABEL_WIDTH = 40
const GRID_HEADER_HEIGHT = 40
const GRID_COLUMN_GAP = 4
const GRID_CONTAINER_PADDING = 96
const MAX_CONTAINER_WIDTH = 1536

const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

interface GridDay {
  date: Date
  dateKey: string
  summary: HabitDaySummary | undefined
}

interface GridWeek {
  start: Date
  days: GridDay[]
}

function heatColor(day: HabitDaySummary | undefined) {
  if (!day?.entry_count) {
    return 'border-zinc-200 bg-zinc-100/80 text-transparent dark:border-zinc-800 dark:bg-zinc-900/80'
  }
  if ((day.normalized_intensity ?? 0) <= 0) return 'border-zinc-300 bg-zinc-200 text-zinc-950'
  if ((day.normalized_intensity ?? 0) < 0.25) return 'border-sky-200 bg-sky-100 text-slate-950'
  if ((day.normalized_intensity ?? 0) < 0.5) return 'border-sky-300 bg-sky-300 text-slate-950'
  if ((day.normalized_intensity ?? 0) < 0.75) return 'border-cyan-300 bg-cyan-300 text-slate-950'
  return 'border-teal-300 bg-teal-300 text-slate-950'
}

/**
 * A yes/no square shows a check only when every pet is done. A bare count such as
 * "3" read like a score; the colour already carries how many pets were done.
 */
function formatCellValue(day: HabitDaySummary | undefined, isYesNo: boolean) {
  if (!isYesNo) return formatDisplayValue(day)
  // For yes/no the backend's display_value is the number of pets marked yes.
  if (!day?.entry_count || !day.display_value) return ''
  return day.display_value >= (day.visible_pet_count ?? Infinity) ? '✓' : ''
}

function formatDisplayValue(day: HabitDaySummary | undefined) {
  if (!day?.entry_count || day.display_value === null || day.display_value === undefined) {
    return ''
  }

  const value = day.display_value
  if (!Number.isFinite(value)) {
    return ''
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function getMonthLabel(date: Date, locale: string, withYear: boolean) {
  return new Intl.DateTimeFormat(
    locale,
    withYear ? { month: 'short', year: 'numeric' } : { month: 'short' }
  ).format(date)
}

export default function HabitDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const location = useLocation()
  const habitId = Number(id)
  const { t, i18n } = useTranslation(['habits', 'common'])
  const queryClient = useQueryClient()
  const isOnline = useNetworkStatus()
  const [dayDialogDate, setDayDialogDate] = useState<string | null>(null)
  const [deleteDraft, setDeleteDraft] = useState<{ dirty: boolean } | null>(null)
  if (useInputsChanged([location.key])) {
    setDayDialogDate(null)
    setDeleteDraft(null)
  }
  const [gridContainerNode, setGridContainerNode] = useState<HTMLDivElement | null>(null)
  const [weekdayLabelsMeasureNode, setWeekdayLabelsMeasureNode] = useState<HTMLDivElement | null>(
    null
  )
  const [visibleWeeks, setVisibleWeeks] = useState(MIN_VISIBLE_WEEKS)
  const [weekdayLabelWidth, setWeekdayLabelWidth] = useState(MIN_DAY_LABEL_WIDTH)

  const habitQuery = useGetHabitsHabit(habitId, {
    query: { enabled: habitId > 0 },
  })
  const habit = habitQuery.data
  // Reads the clock on purpose: "today" is recomputed when the habit's timezone arrives or changes.
  // oxlint-disable-next-line react/purity
  const todayKey = useMemo(() => getHabitDateKey(new Date(), habit?.timezone), [habit?.timezone])
  const today = useMemo(() => dateFromHabitDateKey(todayKey), [todayKey])
  const endDate = todayKey
  const heatmapQuery = useGetHabitsHabitHeatmap(
    habitId,
    { end_date: endDate, weeks: MAX_HEATMAP_WEEKS },
    { query: { enabled: habitId > 0 } }
  )
  const projectedHeatmapDays = useProjectedHabitHeatmap(habit, heatmapQuery.data ?? [])
  const offlineOperations = useOfflineOperations(true)
  const queuedUpdate = findHabitUpdate(offlineOperations, habitId)
  useEffect(() => {
    if (queuedUpdate?.status === 'conflicted') {
      void queryClient.invalidateQueries({ queryKey: getGetHabitsHabitQueryKey(habitId) })
    }
  }, [habitId, queryClient, queuedUpdate?.status])
  const editorHabit = useMemo(() => {
    if (!habit || !queuedUpdate || !isHabitUpdatePayload(queuedUpdate.payload)) return habit
    const projected = projectHabit(habit, queuedUpdate.payload)
    return { ...projected, updated_at: queuedUpdate.baseVersion ?? habit.updated_at }
  }, [habit, queuedUpdate])
  const dayMarkers = useMemo(
    () => buildHabitDayMarkerMap(habitId, offlineOperations),
    [habitId, offlineOperations]
  )
  const { data: myPetsSections } = useGetMyPetsSections()

  const archiveHabit = usePostHabitsHabitArchive({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: getGetHabitsHabitQueryKey(habitId),
        })
        await queryClient.invalidateQueries({
          queryKey: getGetHabitsQueryKey(),
        })
        toast.success('habits:messages.archived')
      },
    },
  })
  const restoreHabit = usePostHabitsHabitRestore({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: getGetHabitsHabitQueryKey(habitId),
        })
        await queryClient.invalidateQueries({
          queryKey: getGetHabitsQueryKey(),
        })
        toast.success('habits:messages.restored')
      },
    },
  })
  const updateHabit = usePutHabitsHabit({
    mutation: {
      onError: (error) => {
        if (isAxiosError(error) && error.response?.status === 409) {
          void queryClient.invalidateQueries({ queryKey: getGetHabitsHabitQueryKey(habitId) })
        }
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: getGetHabitsHabitQueryKey(habitId),
        })
        void queryClient.invalidateQueries({
          queryKey: getGetHabitsQueryKey(),
        })
        toast.success('habits:messages.updated')
      },
    },
  })
  const deleteHabit = useDeleteHabitsHabit({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: getGetHabitsQueryKey(),
        })
        toast.success('habits:messages.deleted')
        setDeleteDraft(null)
        void navigate('/habits', { replace: true })
      },
    },
  })

  const isEditRoute = location.pathname.endsWith('/edit')
  const editOpen = isEditRoute && Boolean(habit?.capabilities?.can_edit)
  const canTrackHabit = (habit?.pet_count ?? 0) > 0
  const isYesNo = habit?.value_type === 'yes_no'

  const ownedPets = useMemo<HabitPetSummary[]>(
    () =>
      (myPetsSections?.owned ?? []).map((pet) => ({
        id: pet.id,
        name: pet.name,
        photo_url: pet.photo_url,
      })),
    [myPetsSections]
  )

  const dateMap = useMemo(
    () => new Map(projectedHeatmapDays.map((day) => [day.date ?? '', day])),
    [projectedHeatmapDays]
  )
  const startDate = useMemo(
    () =>
      startOfWeek(subWeeks(today, MAX_HEATMAP_WEEKS - 1), {
        weekStartsOn: 1,
      }),
    [today]
  )
  const weeks = useMemo<GridWeek[]>(() => {
    return Array.from({ length: MAX_HEATMAP_WEEKS }).map((_, weekIndex) => {
      const weekStart = addWeeks(startDate, weekIndex)
      const days = Array.from({ length: GRID_ROWS }).map((__, dayIndex) => {
        const date = addDays(weekStart, dayIndex)
        const dateKey = format(date, 'yyyy-MM-dd')

        return {
          date,
          dateKey,
          summary: dateMap.get(dateKey),
        }
      })

      return { start: weekStart, days }
    })
  }, [dateMap, startDate])
  const visibleWeeksData = useMemo(
    () => weeks.slice(Math.max(0, weeks.length - visibleWeeks)),
    [visibleWeeks, weeks]
  )
  const locale = i18n.resolvedLanguage ?? i18n.language
  const monthLabels = useMemo(() => {
    return visibleWeeksData.flatMap((week, index) => {
      const previousWeek = visibleWeeksData[index - 1]
      const firstDay = week.days[0]
      const firstOfMonth = week.days.find((day) => day.date.getDate() === 1)?.date

      if (index === 0 && firstDay) {
        return [
          {
            column: 1,
            label: getMonthLabel(firstDay.date, locale, firstDay.date.getMonth() === 0),
          },
        ]
      }

      if (
        !firstOfMonth ||
        previousWeek?.days.some((day) => day.date.getMonth() === firstOfMonth.getMonth())
      ) {
        return []
      }

      return [
        {
          column: index + 1,
          label: getMonthLabel(firstOfMonth, locale, firstOfMonth.getMonth() === 0),
        },
      ]
    })
  }, [locale, visibleWeeksData])
  const weekdayLabels = useMemo(() => WEEKDAY_KEYS.map((key) => t(`weekdays.${key}`)), [t])
  const heatmapWidth = useMemo(
    () => visibleWeeks * DAY_CELL_SIZE + visibleWeeks * GRID_COLUMN_GAP + weekdayLabelWidth,
    [visibleWeeks, weekdayLabelWidth]
  )

  useLayoutEffect(() => {
    const node = gridContainerNode
    const labelNode = weekdayLabelsMeasureNode

    if (!node || !labelNode) {
      return
    }

    let frame = 0

    const calculateVisibleWeeks = () => {
      const measuredLabelWidth = Math.max(
        MIN_DAY_LABEL_WIDTH,
        Math.ceil(labelNode.getBoundingClientRect().width)
      )
      const measuredWidth = Math.max(
        node.offsetWidth,
        node.clientWidth,
        Math.floor(node.getBoundingClientRect().width)
      )
      const viewportWidth =
        typeof window === 'undefined'
          ? 0
          : Math.max(window.innerWidth, document.documentElement.clientWidth)
      const effectiveViewportWidth = Math.min(viewportWidth, MAX_CONTAINER_WIDTH)
      const fallbackViewportWidth = Math.max(effectiveViewportWidth - GRID_CONTAINER_PADDING, 0)
      const containerWidth = measuredWidth > DAY_CELL_SIZE ? measuredWidth : fallbackViewportWidth
      const visibleWeekCount = Math.floor(
        (containerWidth - measuredLabelWidth) / (DAY_CELL_SIZE + GRID_COLUMN_GAP)
      )

      setWeekdayLabelWidth(measuredLabelWidth)
      setVisibleWeeks(Math.min(MAX_HEATMAP_WEEKS, Math.max(MIN_VISIBLE_WEEKS, visibleWeekCount)))
    }

    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(calculateVisibleWeeks)
    }

    measure()

    const resizeObserver = new ResizeObserver(() => {
      measure()
    })

    resizeObserver.observe(node)
    resizeObserver.observe(labelNode)
    window.addEventListener('resize', measure)

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [gridContainerNode, weekdayLabelsMeasureNode, habitQuery.isLoading, heatmapQuery.isLoading])

  useEffect(() => {
    if (!habit || !isEditRoute) {
      return
    }

    if (habit.capabilities?.can_edit) {
      return
    }

    void navigate(`/habits/${String(habitId)}`, { replace: true })
  }, [habit, habitId, isEditRoute, navigate])

  const handleEditDialogOpenChange = (open: boolean) => {
    if (open) {
      if (!isEditRoute) {
        void navigate(`/habits/${String(habitId)}/edit`)
      }
      return
    }

    if (isEditRoute) {
      goBack(`/habits/${String(habitId)}`)
    }
  }

  if (habitQuery.isLoading) {
    return <LoadingState message={t('loadingDetail')} />
  }

  if (!habit) {
    return <ErrorState error={t('errors.notFound')} />
  }

  return (
    <PageContainer className="space-y-6">
      <AppBreadcrumbs
        className="mb-0"
        items={[
          { label: t('common:nav.home'), to: '/' },
          { label: t('title'), to: '/habits' },
          { label: habit.name },
        ]}
      />

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="truncate text-3xl font-bold text-foreground">{habit.name}</h1>
            {habit.archived_at && <Badge variant="secondary">{t('badges.archived')}</Badge>}
            {habit.reminder_enabled && (
              <Badge variant="outline" className="gap-1 font-normal">
                <Bell className="h-3 w-3" />
                {habit.reminder_time ?? '--:--'}
              </Badge>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={t('grid.description')}
                  className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <CircleHelp className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="max-w-xs text-sm" side="top">
                <p>{t('grid.description')}</p>
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex items-center gap-1">
            {habit.capabilities?.can_archive && habit.archived_at ? (
              <Button
                variant="outline"
                disabled={!isOnline || restoreHabit.isPending}
                onClick={() => {
                  void restoreHabit.mutateAsync({ habit: habitId })
                }}
              >
                {t('restore')}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
              disabled={!canTrackHabit}
              title={canTrackHabit ? t('logSelectedDay') : t('noCurrentPets')}
              aria-label={t('logSelectedDay')}
              onClick={() => {
                setDayDialogDate(endDate)
              }}
            >
              <CalendarPlus className="h-4 w-4" />
            </Button>
            {habit.capabilities?.can_edit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  handleEditDialogOpenChange(true)
                }}
                aria-label={t('edit')}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {heatmapQuery.isLoading && (
            <p role="status" className="text-sm text-muted-foreground">
              {t('loadingDetail')}
            </p>
          )}
          <div
            className="w-full min-w-0"
            ref={setGridContainerNode}
            hidden={heatmapQuery.isLoading}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute invisible"
              ref={setWeekdayLabelsMeasureNode}
            >
              <div className="flex flex-col gap-y-1.5">
                {weekdayLabels.map((label) => (
                  <div key={`measure-${label}`} className="pl-2 text-sm text-muted-foreground">
                    {label}
                  </div>
                ))}
              </div>
            </div>
            <div className="overflow-hidden">
              <div
                className="ml-auto grid w-max items-center gap-x-1 gap-y-1.5"
                style={{
                  gridTemplateColumns: `repeat(${String(visibleWeeks)}, ${String(DAY_CELL_SIZE)}px) ${String(weekdayLabelWidth)}px`,
                  gridTemplateRows: `${String(GRID_HEADER_HEIGHT)}px repeat(${String(GRID_ROWS)}, ${String(DAY_CELL_SIZE)}px)`,
                  width: `${String(heatmapWidth)}px`,
                }}
              >
                {monthLabels.map(({ column, label }) => (
                  <div
                    key={`${label}-${String(column)}`}
                    className="self-end text-sm font-medium text-muted-foreground"
                    style={{
                      gridColumn: `${String(column)} / span 1`,
                      gridRow: '1',
                    }}
                  >
                    {label}
                  </div>
                ))}

                {visibleWeeksData.flatMap((week, weekIndex) =>
                  week.days.flatMap((day, dayIndex) => {
                    if (day.date > today) {
                      return []
                    }

                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        className={cn(
                          'relative flex items-center justify-center rounded-md border text-[11px] font-semibold tracking-tight transition hover:ring-2 hover:ring-primary/40',
                          heatColor(day.summary),
                          day.dateKey === todayKey &&
                            'ring-2 ring-primary ring-offset-1 ring-offset-background'
                        )}
                        aria-current={day.dateKey === todayKey ? 'date' : undefined}
                        style={{
                          gridColumn: String(weekIndex + 1),
                          gridRow: String(dayIndex + 2),
                          height: `${String(DAY_CELL_SIZE)}px`,
                          width: `${String(DAY_CELL_SIZE)}px`,
                        }}
                        title={
                          !day.summary?.entry_count
                            ? `${day.dateKey}: ${t('grid.emptyDay')}`
                            : isYesNo
                              ? `${day.dateKey}: ${t('grid.petsDone', {
                                  count: day.summary.display_value ?? 0,
                                  total: day.summary.visible_pet_count ?? day.summary.entry_count,
                                })}`
                              : `${day.dateKey}: ${formatDisplayValue(day.summary)} (${String(day.summary.entry_count)})`
                        }
                        onClick={() => {
                          setDayDialogDate(day.dateKey)
                        }}
                      >
                        {dayMarkers.get(day.dateKey) ? (
                          <span className="pointer-events-none absolute right-0 top-0">
                            <OfflineSyncMarker
                              marker={dayMarkers.get(day.dateKey)}
                              className="px-0.5 py-0 text-[7px]"
                            />
                          </span>
                        ) : null}
                        {formatCellValue(day.summary, isYesNo)}
                      </button>
                    )
                  })
                )}

                {weekdayLabels.map((label, index) => (
                  <div
                    key={label}
                    className="pl-2 text-sm text-muted-foreground"
                    style={{
                      gridColumn: String(visibleWeeks + 1),
                      gridRow: String(index + 2),
                    }}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <HabitPetSummaryCard habit={habit} />

      <HabitFormDialog
        open={editOpen}
        onOpenChange={handleEditDialogOpenChange}
        initialHabit={editorHabit}
        onRetrySync={(operation) => void replayHabitUpdateOperation(queryClient, operation)}
        blockedUpdate={
          queuedUpdate && (isOnline || !canAmend(queuedUpdate)) ? queuedUpdate : undefined
        }
        ownedPets={ownedPets}
        allowPetSelection={Boolean(habit.capabilities?.can_delete)}
        canArchive={Boolean(habit.capabilities?.can_archive && !habit.archived_at)}
        canDelete={Boolean(habit.capabilities?.can_delete)}
        archiveDisabled={archiveHabit.isPending}
        deleteDisabled={deleteHabit.isPending}
        onArchive={async () => {
          await archiveHabit.mutateAsync({ habit: habitId })
        }}
        onDelete={(dirty) => {
          setDeleteDraft({ dirty })
        }}
        onSubmit={async (payload, baseVersion) => {
          if (isOnline) {
            const data = baseVersion ? { ...payload, base_version: baseVersion } : payload
            await updateHabit.mutateAsync({ habit: habitId, data })
          } else {
            await enqueueOrReplaceHabitUpdate(habitId, payload, baseVersion)
            toast.success('habits:messages.updated')
          }
        }}
      />

      {dayDialogDate && (
        <HabitDayDialog
          habit={habit}
          date={dayDialogDate}
          open={Boolean(dayDialogDate)}
          onOpenChange={(open) => {
            if (!open) {
              setDayDialogDate(null)
            }
          }}
          onSaved={() => {
            void queryClient.invalidateQueries({
              queryKey: getGetHabitsHabitHeatmapQueryKey(habitId, {
                end_date: endDate,
                weeks: MAX_HEATMAP_WEEKS,
              }),
            })
            // Omit the params so every cached range of the "By pet" summary refetches.
            void queryClient.invalidateQueries({
              queryKey: getGetHabitsHabitPetSummaryQueryKey(habitId),
            })
          }}
        />
      )}

      <AlertDialog
        open={deleteDraft !== null}
        onOpenChange={(open) => {
          if (!open && !deleteHabit.isPending) setDeleteDraft(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteConfirm.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('deleteConfirm.description')}
              {deleteDraft?.dirty && ` ${t('common:discardChanges.description')}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteHabit.isPending}>
              {t('common:actions.cancel')}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                void deleteHabit.mutateAsync({ habit: habitId }).catch(() => {
                  toast.error('common:errors.generic')
                })
              }}
              disabled={!isOnline || deleteHabit.isPending}
            >
              {t('delete')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  )
}

function findHabitUpdate(operations: readonly OfflineOperation[], habitId: number) {
  return operations.find(
    ({ status, payload }) =>
      status !== 'synced' && isHabitUpdatePayload(payload) && payload.habitId === habitId
  )
}

function canAmend(operation: OfflineOperation) {
  return operation.status === 'pending' && operation.attempts === 0
}

async function enqueueOrReplaceHabitUpdate(
  habitId: number,
  payload: PutHabitsHabitBody,
  baseVersion?: string
) {
  const existingOperation = findHabitUpdate(await listOperations(), habitId)
  const nextPayload = {
    kind: 'habit-update',
    habitId,
    data: payload as Record<string, unknown>,
  }

  if (existingOperation && isHabitUpdatePayload(existingOperation.payload)) {
    // Replay can claim the operation between the snapshot and this serialized write.
    const amended = await updateOperation(
      existingOperation.id,
      {
        status: 'pending',
        payload: {
          ...nextPayload,
          data: { ...existingOperation.payload.data, ...nextPayload.data },
        },
        baseVersion: existingOperation.baseVersion ?? baseVersion,
        lastError: undefined,
      },
      canAmend
    )
    if (!amended) throw new Error('Habit update already claimed for replay')
    return existingOperation.id
  }

  const idempotencyKey = generateQueueId()

  return enqueueOperation({
    idempotencyKey,
    entityType: 'habit',
    entityId: habitId,
    operation: 'update',
    baseVersion,
    payload: nextPayload,
  })
}
