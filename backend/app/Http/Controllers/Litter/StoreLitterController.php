<?php

declare(strict_types=1);

namespace App\Http\Controllers\Litter;

use App\Exceptions\GroupException;
use App\Exceptions\InvalidPetDataException;
use App\Http\Controllers\Controller;
use App\Models\Litter;
use App\Models\PetType;
use App\Models\User;
use App\Services\Litter\LitterCreationService;
use App\Services\Pet\BirthdayValidationService;
use App\Traits\ApiResponseTrait;
use App\Traits\HandlesValidation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use OpenApi\Attributes as OA;

#[OA\Post(
    path: '/api/litters',
    summary: 'Create a litter',
    description: 'Creates a litter plus all its member pets in one transaction. Members receive auto-generated names when none is provided.',
    tags: ['Litters'],
    security: [['sanctum' => []]],
    requestBody: new OA\RequestBody(
        required: true,
        content: new OA\JsonContent(
            required: ['pet_type_id', 'country', 'members'],
            properties: [
                new OA\Property(property: 'name', type: 'string', nullable: true, example: 'My Litter', description: 'Optional litter name; server generates a date-based name when omitted'),
                new OA\Property(property: 'pet_type_id', type: 'integer', example: 1, description: 'Shared pet type for all members; must support litters'),
                new OA\Property(property: 'country', type: 'string', example: 'VN', description: 'ISO 3166-1 alpha-2 country code'),
                new OA\Property(property: 'state', type: 'string', nullable: true, example: 'Hanoi'),
                new OA\Property(property: 'city_id', type: 'integer', nullable: true, example: 1),
                new OA\Property(property: 'group_id', type: 'integer', nullable: true, example: 1, description: 'Optional group to attach all member pets to; actor must be an active admin'),
                new OA\Property(property: 'address', type: 'string', nullable: true, example: '123 Main St'),
                new OA\Property(property: 'description', type: 'string', nullable: true, example: 'Found in a box'),
                new OA\Property(property: 'birthday', type: 'string', format: 'date', nullable: true, example: '2024-06-01'),
                new OA\Property(property: 'birthday_precision', type: 'string', enum: ['day', 'month', 'year', 'unknown'], nullable: true, example: 'day'),
                new OA\Property(property: 'birthday_year', type: 'integer', nullable: true, example: 2024),
                new OA\Property(property: 'birthday_month', type: 'integer', nullable: true, example: 6),
                new OA\Property(property: 'birthday_day', type: 'integer', nullable: true, example: 1),
                new OA\Property(
                    property: 'members',
                    type: 'array',
                    items: new OA\Items(
                        type: 'object',
                        properties: [
                            new OA\Property(property: 'name', type: 'string', nullable: true, example: 'Kitten 1'),
                            new OA\Property(property: 'sex', type: 'string', enum: ['male', 'female', 'not_specified'], nullable: true, example: 'female'),
                            new OA\Property(property: 'weight_kg', type: 'number', format: 'float', nullable: true, example: 0.3),
                        ]
                    ),
                    description: 'Between 2 and the configured maximum members'
                ),
            ]
        )
    ),
    responses: [
        new OA\Response(
            response: 201,
            description: 'Litter created successfully',
            content: new OA\JsonContent(ref: '#/components/schemas/LitterResponse')
        ),
        new OA\Response(response: 422, description: 'Validation error'),
        new OA\Response(response: 403, description: 'Forbidden'),
    ]
)]
class StoreLitterController extends Controller
{
    use ApiResponseTrait, HandlesValidation;

    public function __invoke(Request $request, LitterCreationService $litterCreationService, BirthdayValidationService $birthdayValidation): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->cannot('create', Litter::class)) {
            return $this->sendError(__('messages.forbidden'), 403);
        }

        $minMembers = (int) config('litters.min_members');
        $maxMembers = (int) config('litters.max_members');

        if ($request->filled('birthday') && ! $request->filled('birthday_precision')) {
            $request->merge(['birthday_precision' => 'day']);
        }

        $latestBirthday = $this->latestCalendarDate();

        $rules = [
            'name' => 'nullable|string|max:255',
            'pet_type_id' => 'required|integer|exists:pet_types,id',
            'country' => 'required|string|size:2',
            'state' => 'nullable|string|max:255',
            'city_id' => 'nullable|integer|exists:cities,id',
            'address' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'birthday' => $this->dateValidationRules(required: false, allowFuture: false),
            ...$birthdayValidation->componentRules($latestBirthday),
            'members' => ['required', 'array', 'min:'.$minMembers, 'max:'.$maxMembers],
            'members.*.name' => 'nullable|string|max:255',
            'members.*.sex' => 'nullable|in:male,female,not_specified',
            'members.*.weight_kg' => 'nullable|numeric|min:0|max:200',
            'group_id' => ['nullable', 'integer', Rule::exists('groups', 'id')->whereNull('deleted_at')],
        ];

        $validator = Validator::make($request->all(), $rules);

        $validator->after(function ($v) use ($request, $latestBirthday, $birthdayValidation): void {
            $petTypeId = $request->input('pet_type_id');
            if ($petTypeId) {
                $petType = PetType::find($petTypeId);
                if ($petType && ! $petType->supports_litters) {
                    $v->errors()->add('pet_type_id', __('litters.errors.unsupported_type'));
                }
            }

            $birthdayValidation->validatePrecision($request->all(), $latestBirthday, $v->errors());
        });

        $validator->validate();

        $data = $validator->validated();

        try {
            $litter = $litterCreationService->create($user, $data);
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

        return $this->sendSuccess($litter, 201);
    }
}
