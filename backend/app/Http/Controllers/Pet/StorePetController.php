<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pet;

use App\Exceptions\DuplicatePetException;
use App\Exceptions\GroupException;
use App\Exceptions\InvalidPetDataException;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Pet\BirthdayValidationService;
use App\Services\Pet\PetCreationService;
use App\Services\SharingSuggestionService;
use App\Traits\ApiResponseTrait;
use App\Traits\HandlesValidation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/pets',
    summary: 'Create a new pet',
    description: 'Creates a pet profile. The request must include country as an ISO 3166-1 alpha-2 code (for example, VN).',
    tags: ['Pets'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(
        required: true,
        content: new OA\JsonContent(ref: '#/components/schemas/Pet')
    ),
    responses: [
        new OA\Response(
            response: 201,
            description: 'Pet created successfully',
            content: new OA\JsonContent(ref: '#/components/schemas/PetResponse')
        ),
        new OA\Response(
            response: 422,
            description: 'Validation error'
        ),
    ]
)]
class StorePetController extends Controller
{
    use ApiResponseTrait, HandlesValidation;

    public function __invoke(
        Request $request,
        PetCreationService $petCreationService,
        BirthdayValidationService $birthdayValidation,
        SharingSuggestionService $suggestions,
    ): JsonResponse {
        if ($request->filled('birthday') && ! $request->filled('birthday_precision')) {
            $request->merge(['birthday_precision' => 'day']);
        }

        $latestBirthday = $this->latestCalendarDate();

        $rules = [
            'name' => 'required|string|max:255',
            'sex' => 'nullable|in:male,female,not_specified',
            'country' => 'required|string|size:2',
            'state' => 'nullable|string|max:255',
            'city_id' => 'nullable|integer|exists:cities,id',
            'address' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'pet_type_id' => 'nullable|exists:pet_types,id',
            'allow_duplicate' => 'sometimes|boolean',
            // Category IDs
            'category_ids' => 'nullable|array|max:10',
            'category_ids.*' => 'integer|distinct|exists:categories,id',
            // Viewer / editor permissions
            'viewer_user_ids' => 'nullable|array',
            'viewer_user_ids.*' => 'integer|distinct|exists:users,id',
            'editor_user_ids' => 'nullable|array',
            'editor_user_ids.*' => 'integer|distinct|exists:users,id',
            'group_id' => ['nullable', 'integer', Rule::exists('groups', 'id')->whereNull('deleted_at')],
            // Legacy exact date (optional now)
            'birthday' => $this->dateValidationRules(required: false, allowFuture: false),
            // New precision inputs
            ...$birthdayValidation->componentRules($latestBirthday),
        ];

        $validator = Validator::make($request->all(), $rules);
        $validator->after(function ($v) use ($request, $latestBirthday, $birthdayValidation, $suggestions): void {
            $birthdayValidation->validatePrecision($request->all(), $latestBirthday, $v->errors());

            foreach (['viewer_user_ids', 'editor_user_ids'] as $field) {
                $userIds = $request->input($field);
                if (is_array($userIds) && ! $suggestions->canAssignPetRoles($request->user(), $userIds)) {
                    $v->errors()->add($field, __('messages.sharing.user_not_suggested'));
                }
            }
        });

        $validator->validate();
        $data = $validator->validated();
        $allowDuplicate = (bool) ($data['allow_duplicate'] ?? false);
        unset($data['allow_duplicate']);

        try {
            $pet = DB::transaction(function () use ($request, $petCreationService, $data, $allowDuplicate) {
                return $petCreationService->create($request->user(), $data, $allowDuplicate);
            });
        } catch (DuplicatePetException $e) {
            return response()->json([
                'success' => false,
                'data' => ['existing_pet_ids' => $e->existingPetIds],
                'message' => 'A pet with the same name and species already exists.',
                'error' => 'duplicate_pet',
            ], 409);
        } catch (InvalidPetDataException $e) {
            $message = match ($e->getMessage()) {
                InvalidPetDataException::CITY_NOT_FOUND => __('messages.city.not_found'),
                InvalidPetDataException::CITY_COUNTRY_MISMATCH => __('messages.city.country_mismatch'),
                InvalidPetDataException::INVALID_CATEGORIES => 'Every category must be visible and match the pet type.',
                default => $e->getMessage(),
            };

            return $this->sendError($message, 422);
        } catch (GroupException $e) {
            $code = $e->getMessage();
            $status = match ($code) {
                'last_admin_required',
                'already_a_member',
                'pet_already_assigned' => 422,
                default => 403,
            };

            return $this->sendError(__('groups.'.$code), $status);
        }

        $pet->load(['petType', 'categories', 'viewers:id,name', 'editors:id,name', 'city']);
        $pet->viewers->each->setVisible(User::IDENTITY_FIELDS);
        $pet->editors->each->setVisible(User::IDENTITY_FIELDS);

        return $this->sendSuccess($pet, 201);
    }
}
