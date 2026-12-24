# Android Trusted Web Activity

Meo Mai Moi's Android application is a Trusted Web Activity (TWA) around the
production PWA at `https://meo-mai-moi.com`. The Android wrapper lives in
`android/`; product code remains in the web application.

The Play artifact is an Android App Bundle (AAB). APKs are only for local device
QA. Android `versionCode` and `versionName` describe wrapper releases and are
independent of the web app's `X-App-Version`.

Private Play Console state, keystore custody,
testing participants, and live deployment details are intentionally documented
outside this public repository.

## Application identity

- Origin: `https://meo-mai-moi.com`
- Package: `com.meomaimoi.app`
- Canonical web manifest: `https://meo-mai-moi.com/site.webmanifest`
- Web manifest start URL: `/build/index.html`
- Android wrapper start URL: `/build/index.html?app_context=google_play_twa`
- Digital Asset Links: `https://meo-mai-moi.com/.well-known/assetlinks.json`

The package name is permanent once registered with an Android distributor.

## Workstation prerequisites

Bubblewrap requires Node.js, a JDK, and Android SDK command-line tools. Verify
the workstation before generating or building the wrapper:

```bash
node --version
java -version
adb version
sdkmanager --version
bubblewrap doctor
```

Install Bubblewrap without `sudo`:

```bash
npm install --global @bubblewrap/cli
```

## Signing boundaries

The upload keystore is a secret release artifact and must never be committed.
Keep it in a backed-up private location and store its passwords in the project's
secret manager. The repo ignores `android/*.jks` and `android/*.keystore` as a
final safety net; ignore rules are not a backup strategy.

Play App Signing creates two relevant certificates:

- The upload certificate signs the AAB sent to Play.
- The Play app-signing certificate signs packages installed by Play.

Production Digital Asset Links must contain the Play app-signing SHA-256
fingerprint. During sideload QA it may also contain the upload certificate
fingerprint so the locally installed APK can verify.

The canonical source is `frontend/public/.well-known/assetlinks.json`; the
frontend asset-copy step mirrors it to Laravel's public root. The checked-in
upload fingerprint supports sideload QA. Add the Play app-signing fingerprint
before testing or releasing a Play-installed build; do not replace the upload
fingerprint while locally signed APK QA is still useful.

Inspect a keystore fingerprint without printing passwords:

```bash
keytool -list -v -keystore /private/path/upload-keystore.jks -alias upload
```

## Generate and update the wrapper

Only for a new wrapper, run initialization from the repository root and choose `android/` as the output
directory when prompted:

```bash
bubblewrap init --manifest=https://meo-mai-moi.com/site.webmanifest
```

Confirm the application identity, launcher label, colors, icons, and initial
wrapper version before accepting the generated project. Override the generated
wrapper `startUrl` with `/build/index.html?app_context=google_play_twa`; the
frontend consumes and removes that marker on startup. Keep the signing-key path
relative and local (for example `upload-keystore.jks`); do not commit the
keystore or either password.

After editing `android/twa-manifest.json`, regenerate Bubblewrap-owned Android
files from inside `android/`. Substitute the intended version for this example.

```bash
bubblewrap update --appVersionName=1.0.1
```

`bubblewrap update` also increments `appVersionCode` unless
`--skipVersionUpgrade` is supplied. Review both version values in
`twa-manifest.json` before building. Bubblewrap may overwrite generated Android
files, so durable configuration belongs in `twa-manifest.json` or in clearly
documented post-generation changes.

Meo Mai Moi has one intentional post-generation change in
`LauncherActivity.getLaunchingUrl()`: it appends the `app_context` marker to
fresh Android App Links and launcher shortcuts. After every `bubblewrap update`,
review that method and restore the customization if Bubblewrap replaced it.

## Build

From `android/`:

```bash
bubblewrap validate --url=https://meo-mai-moi.com
bubblewrap build
```

The build produces a signed APK and AAB. Both outputs are ignored by git. Upload
the AAB to the Android distributor; install the APK only for sideload QA:

```bash
bubblewrap install --apkFile=./app-release-signed.apk
```

The first SDK setup may request Android license acceptance. Read the displayed
terms and accept them before retrying the build.

Do not place passwords in shell history. For automation, provide
`BUBBLEWRAP_KEYSTORE_PASSWORD` and `BUBBLEWRAP_KEY_PASSWORD` through the CI
secret store.

## Digital Asset Links

Serve [the checked-in file](../frontend/public/.well-known/assetlinks.json) at
the exact well-known URL with content type `application/json`. Verify that
`delegate_permission/common.handle_all_urls` names the package and includes
the SHA-256 fingerprint of the certificate that signed the installed build.
An HTTP 200 can also come from the SPA fallback. Check both body and headers.

```bash
curl --fail --silent --show-error \
  https://meo-mai-moi.com/.well-known/assetlinks.json | jq .
curl --fail --silent --show-error --head \
  https://meo-mai-moi.com/.well-known/assetlinks.json
```

If verification fails, the app opens as a Custom Tab with browser chrome. Check
the installed certificate and Chrome's TWA logs on the device:

```bash
adb logcat -v brief | grep -E 'TWAProviderPicker|OriginVerifier|digital_asset_links'
```

Re-test after installing through the distribution track with the Play app-signing certificate.

## Distributor-specific UI

Both the browser-installed PWA and the Play wrapper can run in standalone mode.
The wrapper supplies `app_context=google_play_twa` on startup, shortcuts and
fresh Android App Links. The [frontend](../frontend/src/lib/google-play-twa.ts)
saves the marker in tab-scoped session storage before removing it from the URL.
If storage fails, the marker stays in the URL. Cookies and local storage are
shared with normal browser tabs and would hide support links there too.

Check that external paid-support links such as Patreon are hidden in Play
launches and remain available in the ordinary website and installed PWA.

## Wrapper release checklist

1. Bump wrapper `versionCode` and `versionName` only when the AAB changes.
2. Validate the live PWA and canonical manifest.
3. Build and sideload the APK for smoke QA.
4. Build the signed AAB and upload it to the intended distribution track.
5. Install through the track and re-check Digital Asset Links.
6. Exercise auth, deep links, uploads/camera, back navigation, external links,
   offline cold start, notifications, and distributor-specific UI gating.
7. Record wrapper-specific release notes separately from web release notes.

## Changing artwork

Keep the web manifest ID `/`, scope, start URL and legacy light/dark and `/build/` manifest paths stable. Installed devices can keep checking old URLs with version queries. The browser controls the initial native splash before React runs. Web artwork and the Play wrapper have separate release cycles.

1. Edit `frontend/branding/`. Keep the main mark legible when small, maskable artwork inside the central 80% on an opaque background and the notification silhouette monochrome. Keep an editable loading mark and simplified favicon.
2. From `frontend/` run `vp run icons:generate`, `vp run icons:test`, `bun run build` and `vp run icons:validate`. Check generated Android and web files. Commit source and generated assets together. The manifest sync hashes icon bytes into URLs, including shortcuts, and mirrors the manifests to `backend/public`.
3. Verify current JSON with revalidation on all manifest paths, including old query strings, and PNG responses for the advertised icons. The manifests intentionally advertise ordinary icons only. Keep maskable files available. Changing maskability prompted review on an existing Android installation but did not establish that old production artwork was replaced. Restoring the entries can trigger a second review.
4. Keep an existing installation with old artwork for testing. Record the browser, OS, launcher and WebAPK version before and after checking for an update. Accept any review prompt and verify the actual launcher and splash. A service worker reload alone cannot prove a native update. Check iOS separately. Wrapper resources require a new wrapper build.
