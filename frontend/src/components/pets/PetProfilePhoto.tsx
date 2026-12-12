import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Clock, Images, PawPrint } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from '@/components/ui/carousel'
import { MediaImage } from '@/components/ui/MediaImage'
import { usePendingUploads } from '@/hooks/use-pending-uploads'
import { cn } from '@/lib/utils'
import { getPetOfflineLocalEntityId } from '@/offline/projections/pets'
import type { Pet, PetPhoto } from '@/types/pet'

interface PhotoSlide {
  key: string
  url: string
  photo?: PetPhoto
  galleryIndex?: number
  pending?: boolean
}

export function PetProfilePhoto({
  pet,
  onOpenGallery,
}: {
  pet: Pet
  onOpenGallery?: (index: number, trigger: HTMLButtonElement) => void
}) {
  const { t } = useTranslation(['pets', 'media'])
  const offlineId = getPetOfflineLocalEntityId(pet)
  const uploads = usePendingUploads(
    offlineId
      ? { kind: 'pending-pet', localEntityId: offlineId }
      : { kind: 'pet-photo', petId: pet.id }
  )
  const photos = pet.photos ?? []
  const slides: PhotoSlide[] = [
    ...photos.map((photo, galleryIndex) => ({
      key: String(photo.id),
      url: photo.url,
      photo,
      galleryIndex,
    })),
    ...uploads.map((upload) => ({
      key: upload.id,
      url: upload.previewUrl,
      pending: true,
    })),
  ]
  if (slides.length === 0 && pet.photo_url) {
    slides.push({ key: pet.photo_url, url: pet.photo_url })
  }
  const primaryIndex = Math.max(
    0,
    photos.findIndex((photo) => photo.is_primary)
  )
  const hasImage = slides.length > 0

  return (
    <div className="isolate grid min-w-0 overflow-hidden rounded-xl bg-muted md:row-span-2 [&>*]:col-start-1 [&>*]:row-start-1">
      {hasImage ? (
        <ProfilePhotoCarousel
          key={slides[primaryIndex]?.key}
          slides={slides}
          startIndex={primaryIndex}
          pet={pet}
          onOpenGallery={onOpenGallery}
        />
      ) : (
        <div
          className="grid aspect-video place-items-center pb-9 text-muted-foreground md:aspect-[5/3]"
          role="img"
          aria-label={t('media:alt.placeholder')}
        >
          <PawPrint className="size-16" strokeWidth={1} aria-hidden="true" />
        </div>
      )}
      <div
        className={cn(
          'pointer-events-none z-10 self-end space-y-1 px-4 pb-4 md:px-6 md:pb-6',
          hasImage && 'bg-gradient-to-t from-black via-black/85 to-transparent pt-10 text-white'
        )}
      >
        {pet.status === 'deceased' && (
          <p className="text-sm font-medium">{t('statusLabels.deceased')}</p>
        )}
        <h1
          className={cn(
            'leading-tight font-bold [overflow-wrap:anywhere]',
            pet.name.length > 48 ? 'text-xl md:text-3xl' : 'text-3xl md:text-5xl'
          )}
        >
          {pet.name}
        </h1>
      </div>
    </div>
  )
}

function ProfilePhotoCarousel({
  slides,
  startIndex,
  pet,
  onOpenGallery,
}: {
  slides: PhotoSlide[]
  startIndex: number
  pet: Pet
  onOpenGallery?: (index: number, trigger: HTMLButtonElement) => void
}) {
  const { t } = useTranslation(['pets', 'media'])
  const [api, setApi] = useState<CarouselApi>()
  const [selected, setSelected] = useState(startIndex)
  const slideRefs = useRef<(HTMLDivElement | null)[]>([])
  const moveFocus = useRef(false)
  const current = slides[selected] ?? slides[startIndex]

  useEffect(() => {
    if (!api) return
    const select = () => {
      const index = api.selectedScrollSnap()
      moveFocus.current = slideRefs.current.some(
        (slide, slideIndex) => slideIndex !== index && slide?.contains(document.activeElement)
      )
      setSelected(index)
    }
    select()
    api.on('select', select).on('reInit', select)
    return () => {
      api.off('select', select).off('reInit', select)
    }
  }, [api])

  useLayoutEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    const slide = slideRefs.current[selected]
    const target = slide?.querySelector('button') ?? slide
    target?.focus({ preventScroll: true })
  }, [selected])

  return (
    <Carousel
      aria-label={t('photos.gallery')}
      opts={{
        startIndex,
        watchDrag: slides.length > 1,
        breakpoints: {
          '(prefers-reduced-motion: reduce)': { duration: 0 },
        },
      }}
      setApi={setApi}
    >
      <CarouselContent className="ml-0 touch-pan-y">
        {slides.map(({ key, url, photo, galleryIndex }, index) => {
          const image = (
            <MediaImage
              src={url}
              media={photo}
              sizes="(min-width: 1056px) 576px, (min-width: 768px) 56vw, 100vw"
              alt={t('media:alt.petPhoto', { name: pet.name })}
              className={cn(
                'aspect-[4/3] w-full object-[50%_35%] md:aspect-[5/4]',
                pet.status === 'deceased' && 'grayscale'
              )}
              loading={index === startIndex ? 'eager' : 'lazy'}
            />
          )

          return (
            <CarouselItem
              key={key}
              className="pl-0"
              aria-hidden={selected !== index}
              tabIndex={-1}
              ref={(element) => {
                slideRefs.current[index] = element
              }}
            >
              {onOpenGallery && galleryIndex !== undefined ? (
                <button
                  type="button"
                  className="block w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
                  aria-label={t('photos.openGallery', { name: pet.name })}
                  tabIndex={selected === index ? 0 : -1}
                  onClick={(event) => {
                    onOpenGallery(galleryIndex, event.currentTarget)
                  }}
                >
                  {image}
                </button>
              ) : (
                image
              )}
            </CarouselItem>
          )
        })}
      </CarouselContent>
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2 text-white">
        {slides.length > 1 && (
          <>
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 text-sm"
              aria-live="polite"
            >
              <Images className="size-4 shrink-0" aria-hidden="true" />
              {t('photos.counter', { current: selected + 1, total: slides.length })}
            </span>
            <div className="pointer-events-auto flex shrink-0 gap-1">
              <CarouselPrevious
                variant="ghost"
                className="static size-11 translate-y-0 bg-black/75 text-white hover:bg-black/90 hover:text-white disabled:opacity-40"
              />
              <CarouselNext
                variant="ghost"
                className="static size-11 translate-y-0 bg-black/75 text-white hover:bg-black/90 hover:text-white disabled:opacity-40"
              />
            </div>
          </>
        )}
        {slides.length === 1 && onOpenGallery && current?.galleryIndex !== undefined && (
          <span className="ml-auto rounded-full bg-black/75 p-2" aria-hidden="true">
            <Images className="size-5" />
          </span>
        )}
      </div>
      {current?.pending && (
        <span
          className={cn(
            'pointer-events-none absolute inset-s-3 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 text-sm text-white',
            slides.length > 1 ? 'top-16' : 'top-3'
          )}
        >
          <Clock className="size-4 shrink-0" aria-hidden="true" />
          {t('media:upload.pending')}
        </span>
      )}
    </Carousel>
  )
}
