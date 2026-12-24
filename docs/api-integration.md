# API integration

Use the [interactive reference](https://meo-mai-moi.com/api/documentation) for request bodies and responses. Your own deployment serves the same UI at `/api/documentation` and the generated OpenAPI JSON at `/api/docs`. Check [the routes](../backend/routes/api.php) for the exact token abilities, throttles and replay support on your version.

## Authentication

Sign in to **Developer** at `/developer`. Create one personal access token per integration, select only the required abilities and save the token before closing the dialog. The default is `read`. Revoke a lost token and create a replacement. Only a browser session can manage tokens. For the React app use [cookie authentication](authentication.md).

Send `Authorization: Bearer …` and `Accept: application/json` over HTTPS. Keep credentials out of URLs and logs. The route accepts any one of the abilities in `require.pat.ability`. The user still needs permission on the specific resource. For example, a pet write grant alone cannot log a weight. Reading pet profiles uses `pets:read` (plural), writing uses `pet:write` (singular).

## Log a weight

Use a verified account with edit access to a pet that supports weights. Select `health:write` for the token. The older broad `create` ability also passes the route gate. Set `BASE_URL` to the app origin, `PET_ID` to the number in the pet URL and `TOKEN` to the saved token. This writes a real record. Use a test pet and a date without a measurement.

```bash
day=$(date +%F)
key=$(uuidgen)
curl --fail-with-body --show-error --silent \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $key" \
  --data "{\"weight_kg\":4.2,\"record_date\":\"$day\"}" \
  "$BASE_URL/api/pets/$PET_ID/weights"
```

A successful create returns 201 with the record in `data`. Send nonnegative kilograms and validate the date locally as a real calendar day in `YYYY-MM-DD` format. Only one measurement per pet per day is allowed.

On 422, inspect the top-level `errors` object. `errors.weight_kg` flags the weight. Both invalid and occupied dates produce `errors.record_date` without a separate reason code. Never discard a measurement based on that field alone.

After a timeout, [retry with the original key](#retrying-writes). If the outcome remains uncertain, use a token with `health:read` or `read` for `GET /api/pets/{pet}/weights?page=1`. Check `data.data` for the measurement date and weight, following `data.links.next` as needed. With only `health:write` or no clear match, keep the measurement for review.

For a scale, calibrate the load cell and HX711 amplifier against a known mass. Have the ESP32 wait for a stable reading, subtract the platform weight and store the net value, measurement date and key together before sending. Keep the original date across midnight retries. Omit `tare_weight_kg` for equipment. That field can also write the signed-in person's own weight history. Use a client that verifies the server certificate.

## Retrying writes

- On routes with `idempotent`, generate one `Idempotency-Key` per intended operation. After a timeout or 425, back off and resend the same request with the same key. The server caches successful results for [24 hours by default](../backend/config/offline.php). A replay can return the original result even if the resource later changed. After cache loss or expiry the same key can start a new write. An altered payload or different target with that key can return 409 with `data.code = idempotency_conflict`.
- For versioned edits, send the original `updated_at` as `base_version`. On a stale version, reload and reconcile before submitting a new operation. A missing or blank version skips the [shared comparison](offline-mode.md#writes-and-sync), but endpoint validation can still reject it. For example, [deleting a weight](../backend/app/Http/Controllers/WeightHistory/DeleteWeightController.php) with a `health:write` token requires `base_version`, `expected_weight_kg` and `expected_record_date`.
- Inspect the conflict before retrying. A scoped create may report matching pet, group or ledger IDs. Use `allow_duplicate: true` only after confirming a distinct resource. An active placement conflict has its own code. A different key cannot resolve it.
- On 429 honor `Retry-After`. The shared authenticated and public limits coexist with route-specific write limits. Development limits can be more permissive.

## Agent integrations

The [MCP connection guide](https://github.com/troioi-vn/meo-mcp/blob/main/docs/clients.md) covers client setup. Connector consent grants domain abilities independently. [McpConnectorService](../backend/app/Services/McpConnectorService.php) maps the external scope `pets:write` to `pet:write`. Keep the consent decision in the signed-in browser.

For MCP invitation preview and acceptance, use the resource-specific routes and pass the invitation token in the JSON body. This keeps the secret out of request paths and binds the action to the right resource type. Read the invitation version for consumption, the group or ledger version for membership edits and the pet sharing version for sharing edits. Listing messages leaves read receipts unchanged. A client must issue the explicit read action.

## API conventions

The usual wire format is `{ success, data, message }`. A 204 has no body. Paginated data can itself contain `data`, `links` and `meta`. The app's Axios interceptor unwraps the outer envelope once. Match the wire shape in mocks. Preserve status codes and machine-readable error fields instead of parsing localized messages.

Send `Accept-Language` for localized strings. Include the locale in query keys when a view can choose its own language, as placement posters do. The [poster editor](../frontend/src/pages/placement/request-poster/PlacementPosterPage.tsx) reads the request and pet manually because the generated functions cannot set a per-call language header.

Media URLs can refer to conversions. Use the supplied dimensions and responsive candidates when available, tolerate pending conversions and choose `sizes` in the layout.

For backend changes use [ApiResponseTrait](../backend/app/Traits/ApiResponseTrait.php) and update the controller's OpenAPI attributes. From the repository root run `vp run api:check` to regenerate and typecheck the client. Orval output is ignored and rebuilt in Docker. Keep the [mutator](../frontend/src/api/orval-mutator.ts) aligned with the interceptor.
