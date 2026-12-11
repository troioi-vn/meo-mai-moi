import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAddLedgerPet, useLedgerPets, useRemoveLedgerPet, type Ledger } from '@/api/finance'
import { useMyPetsSections } from '@/api/groups'
import { Button } from '@/components/ui/button'
import { SkeletonRows } from '@/components/ui/skeleton-layout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatLedgerMoney } from '../finance-format'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function PetsPanel({ ledger }: { ledger: Ledger }) {
  const { t, i18n } = useTranslation(['finance', 'common'])
  const { data: ledgerPets, isPending, isError } = useLedgerPets(ledger.id)
  const { data: sections } = useMyPetsSections()
  const add = useAddLedgerPet(ledger.id)
  const remove = useRemoveLedgerPet(ledger.id)
  const candidates = useMemo(() => {
    const seen = new Set<number>()
    return [
      ...(sections?.owned ?? []),
      ...(sections?.fostering_active ?? []),
      ...(sections?.shared ?? []),
    ].filter((pet) => {
      if (seen.has(pet.id) || ledgerPets?.some((current) => current.id === pet.id)) return false
      seen.add(pet.id)
      return true
    })
  }, [ledgerPets, sections])
  const [candidateId, setCandidateId] = useState<number | null>(null)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('areas.pets')}</CardTitle>
        <CardDescription>{t('pets.privacy')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!isPending && candidates.length > 0 && (
          <div className="flex gap-2">
            <Select
              value={candidateId == null ? undefined : String(candidateId)}
              onValueChange={(value) => {
                setCandidateId(Number(value))
              }}
            >
              <SelectTrigger className="flex-1">
                <SelectValue placeholder={t('pets.choose')} />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((pet) => (
                  <SelectItem key={pet.id} value={String(pet.id)}>
                    {pet.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              disabled={candidateId == null}
              onClick={() =>
                candidateId != null &&
                void add.mutateAsync(candidateId).then(() => {
                  setCandidateId(null)
                })
              }
            >
              {t('actions.add')}
            </Button>
          </div>
        )}
        {isPending && <SkeletonRows />}
        {isError && !ledgerPets && (
          <p className="text-sm text-destructive">{t('common:errors.generic')}</p>
        )}
        {ledgerPets?.map((pet) => (
          <div
            key={pet.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded border p-3"
          >
            {pet.can_view_profile ? (
              <Link className="font-medium text-primary underline" to={`/pets/${String(pet.id)}`}>
                {pet.name}
              </Link>
            ) : (
              <span className="font-medium">{pet.name}</span>
            )}
            <span className="text-sm text-muted-foreground">
              {t('summary.incomeShort')}{' '}
              {formatLedgerMoney(pet.income_minor ?? 0, ledger, i18n.language)} ·{' '}
              {t('summary.expenseShort')}{' '}
              {formatLedgerMoney(pet.expense_minor ?? 0, ledger, i18n.language)}
            </span>
            <Button size="sm" variant="outline" onClick={() => void remove.mutateAsync(pet.id)}>
              {t('actions.remove')}
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
