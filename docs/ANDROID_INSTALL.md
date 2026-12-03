# Install MindVault on a device

## Install the web app from the live site

MindVault is installable as a Progressive Web App (PWA) from its HTTPS deployment. Open the site in Chrome on Android or desktop, unlock the vault, and use **Install on this device**. If Chrome does not show its install prompt yet, use the browser menu and choose **Install app** or **Add to Home screen**. On iPhone/iPad Safari, use **Share > Add to Home Screen**.

The PWA caches the built application shell for repeat/offline launches. The first visit needs a connection, and external Firebase or MediaPipe model services still need network access when used. Vault data remains in the browser's encrypted IndexedDB storage; installing on a different browser or device does not automatically copy that local vault.

In **Access & Hands-free**, select **Hand pointer** to use the index finger as a pointer, pinch thumb and index to select, raise index and middle fingers to scroll, or move both index fingertips apart/together to adjust in-app zoom. These options require explicit camera start and can be disabled individually.

## Install the Android APK

The GitHub Actions workflow builds a debug APK on pushes to `master` and on manual workflow runs:

1. Open the repository's **Actions** tab and select **Build MindVault Android APK**.
2. Open the latest successful run and download the `mindvault-android-debug` artifact. Extract `app-debug.apk` from its ZIP.
3. Transfer the APK to the Android device and open it. Android may ask you to allow installs from the browser or file manager used to open it.

This is a debug test build signed with the CI debug key, not a Play Store release. Each CI run can use a different debug signing key, so a later APK may not install as an update over an earlier one. Export an encrypted vault backup before uninstalling an older build; uninstalling clears that app's local data. The PWA is the simpler route for regular use and automatic website updates.

The APK can run local capture and deterministic fallback without Firebase configuration. Native Firebase AI Logic and cloud inference require the Android Firebase registration, a supported device/model, and real registered App Check attestation. For optional CI project configuration, add a GitHub Actions secret named `FIREBASE_ANDROID_CONFIG_BASE64` containing the base64-encoded `google-services.json`; never commit that file. Debug App Check uses Firebase's debug provider: register the token printed by the installed debug build in Firebase Console before expecting enforced cloud requests to work. Release builds use Play Integrity, as described in [Firebase Setup](FIREBASE_SETUP.md#7-android-app).

## Chrome focused-capture extension

The Chrome extension is built with `npm run build:chrome-extension` and loaded unpacked from `browser-capture/extension-build`; the `browser-capture` source folder is not the runnable package. Follow [Focused Web Capture](FOCUSED_WEB_CAPTURE.md) to install it, highlight an excerpt, copy the source details, and import it into MindVault.
