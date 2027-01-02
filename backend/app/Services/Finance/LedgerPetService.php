<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Enums\LedgerPetAssignmentSource;
use App\Exceptions\FinanceException;
use App\Models\Group;
use App\Models\Ledger;
use App\Models\LedgerPetAssignment;
use App\Models\Pet;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class LedgerPetService
{
    /**
     * @param  list<int>  $petIds
     * @return array<int, array{income_minor: int, expense_minor: int}>
     */
    public function allocatedTotalsByPet(Ledger $ledger, array $petIds): array
    {
        if ($petIds === []) {
            return [];
        }

        return $this->allocatedTransactions($ledger)
            ->whereIn('pet_id', $petIds)
            ->groupBy('pet_id')
            ->select('pet_id')
            ->selectRaw("COALESCE(SUM(allocated_minor) FILTER (WHERE type = 'income'), 0) AS income_minor")
            ->selectRaw("COALESCE(SUM(allocated_minor) FILTER (WHERE type = 'expense'), 0) AS expense_minor")
            ->get()
            ->mapWithKeys(static fn ($row): array => [
                (int) $row->pet_id => [
                    'income_minor' => (int) $row->income_minor,
                    'expense_minor' => (int) $row->expense_minor,
                ],
            ])
            ->all();
    }

    /** @return list<array{id: int|null, name: string, total: int}> */
    public function monthlySpendingByPet(Ledger $ledger, CarbonImmutable $month): array
    {
        return $this->allocatedTransactions($ledger, $month)
            ->groupBy('pet_id', 'pet_name_snapshot')
            ->select(['pet_id', 'pet_name_snapshot'])
            ->selectRaw('SUM(allocated_minor) AS total')
            ->get()
            ->map(static fn ($row): array => [
                'id' => $row->pet_id === null ? null : (int) $row->pet_id,
                'name' => (string) $row->pet_name_snapshot,
                'total' => (int) $row->total,
            ])
            ->values()
            ->all();
    }

    /**
     * One pet's part of each transaction, keyed by transaction ID.
     *
     * @param  list<int>  $transactionIds
     * @return array<int, int>
     */
    public function sharesByTransaction(Pet $pet, array $transactionIds): array
    {
        return $this->allocate($this->transactionPets()->whereIn('ledger_transactions.id', $transactionIds))
            ->where('pet_id', $pet->id)
            ->pluck('allocated_minor', 'transaction_id')
            ->map(static fn ($share): int => (int) $share)
            ->all();
    }

    private function allocatedTransactions(Ledger $ledger, ?CarbonImmutable $month = null): Builder
    {
        $transactionPets = $this->transactionPets()->where('ledger_transactions.ledger_id', $ledger->id);

        if ($month !== null) {
            $transactionPets
                ->where('ledger_transactions.type', 'expense')
                ->whereBetween('ledger_transactions.occurred_on', [
                    $month->startOfMonth()->toDateString(),
                    $month->endOfMonth()->toDateString(),
                ]);
        }

        return $this->allocate($transactionPets);
    }

    /** Narrow this by transaction only: dropping a pet here would change the other pets' shares. */
    private function transactionPets(): Builder
    {
        // Ending an assignment leaves its transaction links intact. Count and rank
        // all linked pets before filtering so the remaining pets keep their shares.
        // Links deleted before IDs were recorded fall back to their name snapshot.
        return DB::table('ledger_transaction_pets')
            ->join('ledger_transactions', 'ledger_transactions.id', '=', 'ledger_transaction_pets.ledger_transaction_id')
            ->whereNull('ledger_transactions.deleted_at')
            ->select([
                'ledger_transactions.id AS transaction_id',
                'ledger_transaction_pets.pet_id',
                'ledger_transaction_pets.pet_name_snapshot',
                'ledger_transactions.type',
                'ledger_transactions.amount_minor',
            ])
            ->selectRaw('COUNT(*) OVER (PARTITION BY ledger_transactions.id) AS pet_count')
            ->selectRaw('ROW_NUMBER() OVER (PARTITION BY ledger_transactions.id ORDER BY COALESCE(ledger_transaction_pets.pet_id_snapshot, ledger_transaction_pets.pet_id) NULLS LAST, ledger_transaction_pets.pet_name_snapshot) AS pet_position');
    }

    private function allocate(Builder $transactionPets): Builder
    {
        // Split in minor units and distribute the remainder in ascending pet ID order.
        $allocations = DB::query()->fromSub($transactionPets, 'transaction_pets')
            ->select(['transaction_id', 'pet_id', 'pet_name_snapshot', 'type'])
            ->selectRaw('amount_minor / pet_count + CASE WHEN pet_position <= amount_minor % pet_count THEN 1 ELSE 0 END AS allocated_minor');

        return DB::query()->fromSub($allocations, 'pet_allocations');
    }

    public function addManual(Ledger $ledger, Pet $pet, User $actor): void
    {
        if (! $actor->can('view', $pet)) {
            throw new FinanceException(__('finance.errors.pet_forbidden'), 403);
        }
        DB::transaction(function () use ($ledger, $pet, $actor): void {
            $existing = LedgerPetAssignment::query()->where(['ledger_id' => $ledger->id, 'pet_id' => $pet->id, 'source' => LedgerPetAssignmentSource::MANUAL])->whereNull('end_at')->lockForUpdate()->first();
            if ($existing !== null) {
                return;
            }
            LedgerPetAssignment::query()->create(['ledger_id' => $ledger->id, 'pet_id' => $pet->id, 'source' => LedgerPetAssignmentSource::MANUAL, 'added_by_user_id' => $actor->id, 'start_at' => now()]);
        });
    }

    public function removeManual(Ledger $ledger, Pet $pet): void
    {
        DB::transaction(function () use ($ledger, $pet): void {
            $assignment = LedgerPetAssignment::query()->where(['ledger_id' => $ledger->id, 'pet_id' => $pet->id, 'source' => LedgerPetAssignmentSource::MANUAL])->whereNull('end_at')->lockForUpdate()->first();
            if ($assignment === null) {
                throw new FinanceException(__('finance.errors.manual_pet_not_found'), 404);
            }
            $assignment->update(['end_at' => now()]);
        });
    }

    public function synchronize(Ledger $ledger, Group $group, Pet $pet, bool $available): void
    {
        DB::transaction(function () use ($ledger, $group, $pet, $available): void {
            $query = LedgerPetAssignment::query()->where(['ledger_id' => $ledger->id, 'pet_id' => $pet->id, 'source' => LedgerPetAssignmentSource::GROUP_SYNC, 'source_group_id' => $group->id])->whereNull('end_at');
            $assignment = $query->lockForUpdate()->first();
            if ($available && $assignment === null) {
                LedgerPetAssignment::query()->create(['ledger_id' => $ledger->id, 'pet_id' => $pet->id, 'source' => LedgerPetAssignmentSource::GROUP_SYNC, 'source_group_id' => $group->id, 'start_at' => now()]);
            } elseif (! $available && $assignment !== null) {
                $assignment->update(['end_at' => now()]);
            }
        });
    }

    public function isAvailable(Ledger $ledger, int $petId): bool
    {
        return $ledger->activePetAssignments()->where('pet_id', $petId)->exists();
    }
}
