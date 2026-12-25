<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pet;

use App\Enums\PetRelationshipType;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\City;
use App\Models\Pet;
use App\Models\User;
use App\Services\Pet\BirthdayValidationService;
use App\Services\PetAccessService;
use App\Services\PetRelationshipService;
use App\Services\SharingSuggestionService;
use App\Traits\ApiResponseTrait;
use App\Traits\HandlesAuthentication;
use App\Traits\HandlesOfflineVersionChecks;
use App\Traits\HandlesValidation;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use OpenApi\Attributes as OA;

#[OA\Put(
    path: '/api/pets/{id}',
    summary: 'Update a pet',
    tags: ['Pets'],
    security: [['sanctum' => []]],
    parameters: [
        new OA\Parameter(
            name: 'id',
            in: 'path',
            required: true,
            description: 'ID of the pet to update',
            schema: new OA\Schema(type: 'integer')
        ),
    ],
    requestBody: new OA\RequestBody(
        required: true,
        content: new OA\JsonContent(
            properties: [
                new OA\Property(property: 'name', type: 'string', maxLength: 255),
                new OA\Property(property: 'sex', type: 'string', enum: ['male', 'female', 'not_specified'], nullable: true),
                new OA\Property(property: 'country', type: 'string', minLength: 2, maxLength: 2),
                new OA\Property(property: 'state', type: 'string', maxLength: 255, nullable: true),
                new OA\Property(property: 'city_id', type: 'integer', nullable: true),
                new OA\Property(property: 'address', type: 'string', maxLength: 255, nullable: true),
                new OA\Property(property: 'description', type: 'string', nullable: true),
                new OA\Property(property: 'pet_type_id', type: 'integer'),
                new OA\Property(property: 'category_ids', type: 'array', nullable: true, items: new OA\Items(type: 'integer')),
                new OA\Property(property: 'viewer_user_ids', type: 'array', nullable: true, items: new OA\Items(type: 'integer')),
                new OA\Property(property: 'editor_user_ids', type: 'array', nullable: true, items: new OA\Items(type: 'integer')),
                new OA\Property(property: 'birthday', type: 'string', format: 'date', nullable: true),
                new OA\Property(property: 'birthday_precision', type: 'string', enum: ['day', 'month', 'year', 'unknown'], nullable: true),
                new OA\Property(property: 'birthday_year', type: 'integer', nullable: true),
                new OA\Property(property: 'birthday_month', type: 'integer', minimum: 1, maximum: 12, nullable: true),
                new OA\Property(property: 'birthday_day', type: 'integer', minimum: 1, maximum: 31, nullable: true),
                new OA\Property(property: 'base_version', type: 'string', nullable: true),
            ]
        )
    ),
    responses: [
        new OA\Response(
            response: 200,
            description: 'Pet updated successfully',
            content: new OA\JsonContent(ref: '#/components/schemas/PetResponse')
        ),
        new OA\Response(
            response: 403,
            description: 'Forbidden'
        ),
        new OA\Response(
            response: 422,
            description: 'Validation error'
        ),
    ]
)]
class UpdatePetController extends Controller
{
    use ApiResponseTrait, HandlesValidation;
    use HandlesAuthentication;
    use HandlesOfflineVersionChecks;

    public function __construct(
        protected PetRelationshipService $relationshipService,
        protected PetAccessService $petAccess,
    ) {}

    public function __invoke(
        Request $request,
        Pet $pet,
        BirthdayValidationService $birthdayValidation,
        SharingSuggestionService $suggestions,
    ): JsonResponse {
        /** @var User $user */
        $user = $this->requireAuth($request);

        if (! $this->petAccess->canEdit($user, $pet)) {
            return $this->sendError(__('messages.forbidden'), 403);
        }

        if ($conflictResponse = $this->rejectUnlessBaseVersionMatches($request, $pet)) {
            return $conflictResponse;
        }

        $requestedFields = $request->all();
        $requestsRelationshipSync = array_key_exists('viewer_user_ids', $requestedFields)
            || array_key_exists('editor_user_ids', $requestedFields);
        if ($requestsRelationshipSync && ! $this->petAccess->canManagePeople($user, $pet)) {
            return $this->sendError(__('messages.forbidden'), 403);
        }

        if ($request->filled('birthday') && ! $request->filled('birthday_precision')) {
            $request->merge(['birthday_precision' => 'day']);
        }

        $latestBirthday = $this->latestCalendarDate();

        $rules = [
            'name' => 'sometimes|required|string|max:255',
            'sex' => 'nullable|in:male,female,not_specified',
            'country' => 'sometimes|required|string|size:2',
            'state' => 'nullable|string|max:255',
            'city_id' => 'nullable|integer|exists:cities,id',
            'address' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'pet_type_id' => 'sometimes|required|exists:pet_types,id',
            // Category IDs
            'category_ids' => 'nullable|array|max:10',
            'category_ids.*' => 'integer|distinct|exists:categories,id',
            // Viewer / editor permissions
            'viewer_user_ids' => 'nullable|array',
            'viewer_user_ids.*' => 'integer|distinct|exists:users,id',
            'editor_user_ids' => 'nullable|array',
            'editor_user_ids.*' => 'integer|distinct|exists:users,id',
            'birthday' => $this->dateValidationRules(required: false, allowFuture: false),
            ...$birthdayValidation->componentRules($latestBirthday),
        ];

        $validator = Validator::make($request->all(), $rules);
        $validator->after(function ($v) use ($request, $pet, $latestBirthday, $birthdayValidation, $suggestions): void {
            $birthdayValidation->validatePrecision($request->all(), $latestBirthday, $v->errors());

            foreach (['viewer_user_ids', 'editor_user_ids'] as $field) {
                $userIds = $request->input($field);
                if (is_array($userIds) && ! $suggestions->canAssignPetRoles($request->user(), $userIds, $pet)) {
                    $v->errors()->add($field, __('messages.sharing.user_not_suggested'));
                }
            }
        });
        $validator->validate();
        $data = $validator->validated();
        if (isset($data['country'])) {
            $data['country'] = strtoupper($data['country']);
        }
        $precision = $data['birthday_precision'] ?? $pet->birthday_precision ?? 'unknown';
        $birthdayDate = $pet->birthday; // default retain
        if ($precision === 'day') {
            if (! empty($data['birthday'])) {
                $birthdayDate = $data['birthday'];
                $dt = Carbon::parse($birthdayDate);
                $data['birthday_year'] = (int) $dt->year;
                $data['birthday_month'] = (int) $dt->month;
                $data['birthday_day'] = (int) $dt->day;
            } elseif (! empty($data['birthday_year']) && ! empty($data['birthday_month']) && ! empty($data['birthday_day'])) {
                $birthdayDate = sprintf('%04d-%02d-%02d', $data['birthday_year'], $data['birthday_month'], $data['birthday_day']);
            }
        } else {
            $birthdayDate = null;
            $data['birthday'] = null;
            if ($precision === 'unknown') {
                $data['birthday_year'] = $data['birthday_month'] = $data['birthday_day'] = null;
            } elseif ($precision === 'year') {
                $data['birthday_month'] = $data['birthday_day'] = null;
            } elseif ($precision === 'month') {
                $data['birthday_day'] = null;
            }
        }

        if (array_key_exists('city_id', $data)) {
            if (! empty($data['city_id'])) {
                $countryForCity = $data['country'] ?? $pet->country;
                $city = City::find($data['city_id']);
                if (! $city instanceof City) {
                    return $this->sendError(__('messages.city.not_found'), 422);
                }
                if ($city->country !== $countryForCity) {
                    return $this->sendError(__('messages.city.country_mismatch'), 422);
                }
                $data['city'] = $city->name;
            } else {
                $data['city'] = null;
                $data['city_id'] = null;
            }
        }
        if (isset($data['category_ids'])) {
            $petTypeId = (int) ($data['pet_type_id'] ?? $pet->pet_type_id);
            $visibleCount = Category::query()
                ->visibleTo($user)
                ->where('pet_type_id', $petTypeId)
                ->whereKey($data['category_ids'])
                ->count();
            if ($visibleCount !== count($data['category_ids'])) {
                return $this->sendError('Every category must be visible and match the pet type.', 422);
            }
        }

        $pet->fill(array_filter([
            'name' => $data['name'] ?? null,
            'sex' => $data['sex'] ?? null,
            'birthday' => $birthdayDate,
            'birthday_year' => $data['birthday_year'] ?? null,
            'birthday_month' => $data['birthday_month'] ?? null,
            'birthday_day' => $data['birthday_day'] ?? null,
            'birthday_precision' => $precision,
            'country' => $data['country'] ?? null,
            'state' => $data['state'] ?? null,
            'city_id' => $data['city_id'] ?? null,
            'city' => $data['city'] ?? null,
            'address' => $data['address'] ?? null,
            'description' => $data['description'] ?? null,
            'pet_type_id' => $data['pet_type_id'] ?? null,
        ], fn ($v) => $v !== null));
        $pet->save();

        // Sync categories if provided
        if (isset($data['category_ids'])) {
            $pet->categories()->sync($data['category_ids']);
        }

        // Sync viewers / editors if provided
        if (isset($data['viewer_user_ids'])) {
            $this->relationshipService->syncRelationships($pet, $data['viewer_user_ids'], PetRelationshipType::VIEWER, $request->user());
        }
        if (isset($data['editor_user_ids'])) {
            $this->relationshipService->syncRelationships($pet, $data['editor_user_ids'], PetRelationshipType::EDITOR, $request->user());
        }

        $pet->load(['petType', 'categories', 'viewers:id,name', 'editors:id,name', 'city', 'relationships']);
        $pet->viewers->each->setVisible(User::IDENTITY_FIELDS);
        $pet->editors->each->setVisible(User::IDENTITY_FIELDS);

        $pet->setAttribute('viewer_permissions', $this->petAccess->viewerPermissions($user, $pet));

        return $this->sendSuccess($pet);
    }
}
