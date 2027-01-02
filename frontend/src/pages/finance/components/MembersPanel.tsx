import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/format-date'
import { Plus, QrCode } from 'lucide-react'
import {
  listLedgerMemberSuggestions,
  useAddLedgerMember,
  useCreateLedgerInvitation,
  useLedgerInvitations,
  useLeaveLedger,
  useMembers,
  useRemoveLedgerMember,
  useRevokeLedgerInvitation,
  type Ledger,
} from '@/api/finance'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { SkeletonRows } from '@/components/ui/skeleton-layout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from '@/components/ui/item'
import {
  ResourceSharingDialog,
  type SharingInvitation,
} from '@/components/sharing/ResourceSharingDialog'
import { RevokeInvitationDialog } from '@/components/sharing/RevokeInvitationDialog'
import { toast } from '@/lib/i18n-toast'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export function MembersPanel({ ledger }: { ledger: Ledger }) {
  const { t, i18n } = useTranslation(['finance', 'common'])
  const { user } = useAuth()
  const {
    data,
    isPending: loadingMembers,
    isError: membersError,
    refetch: refetchMembers,
  } = useMembers(ledger.id)
  const invitation = useCreateLedgerInvitation(ledger.id)
  const {
    data: invitations,
    isPending: loadingInvitations,
    isError: invitationsError,
  } = useLedgerInvitations(ledger.id)
  const revoke = useRevokeLedgerInvitation(ledger.id)
  const remove = useRemoveLedgerMember(ledger.id)
  const addMember = useAddLedgerMember(ledger.id)
  const leave = useLeaveLedger(ledger.id)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [initialInvitation, setInitialInvitation] = useState<SharingInvitation | null>(null)
  const [revokeInvitationId, setRevokeInvitationId] = useState<number | null>(null)
  const [removeMemberId, setRemoveMemberId] = useState<number | null>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>{t('areas.members')}</CardTitle>
          <CardDescription>{t('members.equal')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            onClick={() => {
              setInitialInvitation(null)
              setInviteOpen(true)
            }}
          >
            <Plus />
            {t('members.invite')}
          </Button>
          {(loadingMembers || loadingInvitations) && <SkeletonRows count={2} />}
          {((membersError && !data) || (invitationsError && !invitations)) && (
            <p className="text-sm text-destructive">{t('common:errors.generic')}</p>
          )}
          <ItemGroup className="gap-2">
            {invitations
              ?.filter((item) => item.status === 'pending')
              .map((item) => (
                <Item key={item.id} variant="outline" size="sm" className="flex-nowrap">
                  <ItemContent className="min-w-0">
                    <ItemTitle className="line-clamp-none font-normal">
                      {t('members.pendingUntil', {
                        date: formatDate(item.expires_at, i18n.language, 'short'),
                      })}
                    </ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t('members.showQr')}
                      onClick={() => {
                        setInitialInvitation({
                          id: item.id,
                          invitationUrl: item.invitation_url,
                          expiresAt: item.expires_at,
                        })
                        setInviteOpen(true)
                      }}
                    >
                      <QrCode />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setRevokeInvitationId(item.id)
                      }}
                    >
                      {t('members.revoke')}
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            {data?.map((member) => (
              <Item className="flex-nowrap" variant="outline" size="sm" key={member.user_id}>
                <ItemContent className="min-w-0">
                  <ItemTitle>{member.name}</ItemTitle>
                </ItemContent>
                {member.user_id !== user?.id && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setRemoveMemberId(member.user_id)
                    }}
                  >
                    {t('members.remove')}
                  </Button>
                )}
              </Item>
            ))}
          </ItemGroup>
          <div className="border-t pt-4">
            <Button
              variant="destructive"
              onClick={() => {
                setLeaveOpen(true)
              }}
            >
              {t('members.leave')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <ResourceSharingDialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open)
          if (!open) setInitialInvitation(null)
        }}
        targetName={ledger.title}
        description={t('members.shareDescription', { name: ledger.title })}
        initialInvitation={initialInvitation}
        loadSuggestions={() => listLedgerMemberSuggestions(ledger.id)}
        createInvitation={async () => {
          const result = await invitation.mutateAsync()
          return {
            id: result.invitation.id,
            invitationUrl: result.invitation_url,
            expiresAt: result.invitation.expires_at,
          }
        }}
        addSuggested={async (userId) => addMember.mutateAsync(userId)}
        onChanged={() => {
          void refetchMembers()
        }}
      />

      <RevokeInvitationDialog
        open={revokeInvitationId !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeInvitationId(null)
        }}
        pending={revoke.isPending}
        onConfirm={async () => {
          if (revokeInvitationId === null) return
          try {
            await revoke.mutateAsync(revokeInvitationId)
            setRevokeInvitationId(null)
            toast.success('common:messages.invitationRevoked')
          } catch {
            toast.error('common:messages.invitationRevokeFailed')
          }
        }}
      />

      <AlertDialog
        open={removeMemberId !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveMemberId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('members.remove')}</AlertDialogTitle>
            <AlertDialogDescription>{t('members.confirmRemove')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (removeMemberId === null) return
                void remove.mutateAsync(removeMemberId).then(() => {
                  setRemoveMemberId(null)
                })
              }}
            >
              {t('members.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('members.leave')}</AlertDialogTitle>
            <AlertDialogDescription>{t('members.confirmLeave')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={leave.isPending}
              onClick={() => {
                void leave.mutateAsync().then(() => {
                  setLeaveOpen(false)
                })
              }}
            >
              {t('members.leave')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
