<?php

declare(strict_types=1);

namespace App\Http\Controllers\MedicalRecord;

use App\Exceptions\FinanceException;
use App\Http\Controllers\Controller;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Services\Finance\HealthFinanceService;
use App\Traits\ApiResponseTrait;
use App\Traits\HandlesAuthentication;
use App\Traits\HandlesOfflineVersionChecks;
use App\Traits\HandlesPetResources;
use App\Traits\HandlesValidation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use OpenApi\Attributes as OA;

#[OA\Delete(
    path: '/api/pets/{pet}/medical-records/{record}',
    summary: 'Delete a medical record',
    tags: ['Pets'],
    security: [['sanctum' => []]],
    parameters: [
        new OA\Parameter(name: 'pet', in: 'path', required: true, schema: new OA\Schema(type: 'integer')),
        new OA\Parameter(name: 'record', in: 'path', required: true, schema: new OA\Schema(type: 'integer')),
        new OA\Parameter(name: 'linked_transaction', in: 'query', description: 'Required when a finance transaction is linked', schema: new OA\Schema(type: 'string', enum: ['keep', 'delete'])),
    ],
    requestBody: new OA\RequestBody(content: new OA\JsonContent(properties: [
        new OA\Property(property: 'base_version', type: 'string', description: 'Required for health:write PATs'),
        new OA\Property(property: 'expected_record_type', type: 'string', description: 'Required for health:write PATs. Matched against the stored type ignoring case and surrounding whitespace'),
        new OA\Property(property: 'expected_record_date', type: 'string', format: 'date', description: 'Required for health:write PATs'),
    ])),
    responses: [
        new OA\Response(response: 200, description: 'Deleted', content: new OA\JsonContent(properties: [new OA\Property(property: 'data', type: 'boolean', example: true)])),
        new OA\Response(response: 401, description: 'Unauthenticated'),
        new OA\Response(response: 403, description: 'Forbidden'),
        new OA\Response(response: 404, description: 'Not found'),
        new OA\Response(response: 409, description: 'Version or expected target conflict'),
        new OA\Response(response: 422, description: 'Linked transaction choice required'),
    ]
)]
class DeleteMedicalRecordController extends Controller
{
    use ApiResponseTrait;
    use HandlesAuthentication;
    use HandlesOfflineVersionChecks;
    use HandlesPetResources;
    use HandlesValidation;

    public function __invoke(Request $request, Pet $pet, MedicalRecord $record, HealthFinanceService $finance): JsonResponse
    {
        $this->validatePetResource($request, $pet, 'medical', $record);
        $token = $request->user()?->currentAccessToken();
        $isMcpWrite = $token instanceof PersonalAccessToken && $token->can('health:write');
        if ($conflict = $this->rejectUnlessBaseVersionMatches($request, $record)) {
            return $conflict;
        }
        $validated = $request->validate([
            'base_version' => [$isMcpWrite ? 'required' : 'sometimes', 'string'],
            'expected_record_type' => [$isMcpWrite ? 'required' : 'sometimes', 'string', 'max:100'],
            'expected_record_date' => [$isMcpWrite ? 'required' : 'sometimes', 'date_format:Y-m-d'],
        ]);
        // record_type is free text, so match it the way people type it:
        // ignoring case and surrounding spaces.
        if (isset($validated['expected_record_type'])
            && $this->foldRecordType((string) $record->record_type)
                !== $this->foldRecordType($validated['expected_record_type'])) {
            return $this->sendError(__('messages.offline.version_conflict'), 409);
        }
        if (isset($validated['expected_record_date'])
            && $record->record_date?->format('Y-m-d') !== $validated['expected_record_date']) {
            return $this->sendError(__('messages.offline.version_conflict'), 409);
        }
        if ($request->query('linked_transaction') === 'delete'
            && $token instanceof PersonalAccessToken
            && $token->can('health:write')
            && ! $token->can('finance:write')) {
            return $this->sendError('Deleting a linked finance transaction requires finance write access.', 403);
        }
        try {
            $finance->deleteRecord($record, $this->requireAuth($request), $request->query('linked_transaction'));
        } catch (FinanceException $e) {
            return $this->sendError($e->getMessage(), $e->status);
        }

        return $this->sendSuccess(true);
    }

    private function foldRecordType(string $type): string
    {
        return mb_convert_case(mb_trim($type), MB_CASE_FOLD_SIMPLE);
    }
}
