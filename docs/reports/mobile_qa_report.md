# UPI Guard 2.0 — Mobile Application QA & Security Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Host Environment**: Windows 11 workstation (Flutter SDK, Dart SDK, Android SDK/ADB, and macOS/Xcode are **NOT installed** on this host).
- **Honesty & Scope Rule**: No Android emulator, Android physical device, iOS simulator, or iOS physical device tests were executed on this host. All runtime/build items are explicitly classified as **BLOCKED**; static code-level security checks were executed directly against `apps/mobile` source files.

---

## 1. Task 1 — Static Validation (`flutter` CLI)

| Check | Status | Details |
|---|---|---|
| `flutter pub get` | **BLOCKED** | `flutter` binary not found in `PATH` on this Windows host. |
| `flutter analyze` | **BLOCKED** | `flutter` / `dart` SDK not installed on this host (configured to run in `.github/workflows/ci-cd.yml` `mobile-android-ci` job on Ubuntu runner). |
| `flutter test` (`test/mobile_app_test.dart`, 6 tests) | **BLOCKED** | Requires Flutter SDK; 0/6 executed locally. |

---

## 2. Task 2 — Android QA Classification (Separate from iOS)

| Android QA Area | Classification | Notes / Blocker |
|---|---|---|
| Application startup | **BLOCKED** | Requires Flutter SDK + Android SDK/Emulator or physical Android device (`adb` not installed). |
| Login & registration | **BLOCKED** | Same toolchain blocker. |
| API communication | **BLOCKED** | Same toolchain blocker. |
| Fraud reporting & evidence upload | **BLOCKED** | Same toolchain blocker. |
| Location permissions (`ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`) | **BLOCKED** *(Manifest reviewed: PASS)* | Manifest declares least-privilege permissions; runtime denial flow requires Android device/emulator. |
| Notification permissions (`POST_NOTIFICATIONS`) & FCM delivery | **BLOCKED** *(Manifest reviewed: PASS)* | High-priority channel `upi_guard_high_priority_alerts` declared; live FCM delivery requires `google-services.json` + device. |
| Background/foreground lifecycle, network interruption, session expiration | **BLOCKED** | Requires Android runtime environment. |
| **Android Overall Verdict** | **NOT VERIFIED (BLOCKED BY HOST TOOLCHAIN)** | Install Flutter stable SDK + Android SDK 34+ (or run `mobile-android-ci` in GitHub Actions) and execute on-device QA. |

---

## 3. Task 3 — iOS QA Classification (Separate from Android)

| iOS QA Area | Classification | Notes / Blocker |
|---|---|---|
| iOS build (`flutter build ipa` / Xcode) | **BLOCKED** | **Requires macOS + Xcode 15+ + CocoaPods** (unavailable on Windows host). |
| Permissions (`NSLocationWhenInUseUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`) | **BLOCKED** *(Info.plist reviewed: PASS)* | `Info.plist` uses When-In-Use location only (not Always) and clear user-facing rationale strings; runtime prompts require iOS hardware/simulator. |
| APNs push notifications (`remote-notification`) | **BLOCKED** | Requires Apple Developer Program APNs `.p8` key uploaded to Firebase Console + **physical iPhone** (iOS Simulator cannot validate production APNs delivery). |
| Location, evidence upload, API integration, lifecycle, TestFlight | **BLOCKED** | Requires macOS + Xcode + physical iOS device via TestFlight. |
| **iOS Overall Verdict** | **NOT VERIFIED (BLOCKED BY MISSING MACOS / XCODE / APPLE HARDWARE)** | Do NOT claim iOS release readiness until built and tested on macOS + physical iOS hardware. |

---

## 4. Task 4 — Mobile Security Audit (Static Code Review & Remediations)

| Security Control | Initial Audit | Remediation Applied | Static Status |
|---|---|---|---|
| **Token Storage** | `flutter_secure_storage` with `encryptedSharedPreferences: true` (Android) and `KeychainAccessibility.first_unlock` (iOS) | Upgraded iOS Keychain accessibility to `KeychainAccessibility.first_unlock_this_device` in `secure_session_storage.dart` so session JWTs never sync to iCloud Keychain backups. | **PASS (Static)** |
| **Sensitive Local Data** | Zero plaintext `SharedPreferences`; `android:allowBackup="false"` in `AndroidManifest.xml`; no separate mobile fraud database | Confirmed clean. | **PASS (Static)** |
| **Debug Logging** | Static scan confirmed **0** `print()` or `debugPrint()` calls across `apps/mobile/lib/**/*.dart` | Confirmed clean. | **PASS (Static)** |
| **Insecure API Configuration** | `AppConfig.apiBaseUrl` did not reject cleartext `http://` URLs when `APP_ENV != development` | Added fail-closed `StateError` in `apps/mobile/lib/core/config/app_config.dart` forbidding non-HTTPS `API_BASE_URL` in staging/production. | **PASS (Static)** |
| **Certificate Validation** | Zero `badCertificateCallback` overrides; `android:usesCleartextTraffic="false"`; iOS ATS strict (no `NSAllowsArbitraryLoads`) | Confirmed OS TLS certificate validation is intact. | **PASS (Static)** |
| **Deep-Link / Notification Payload Handling** | `PushNotificationService.extractDeepLinkPath` accepted any `/`-prefixed route | Added explicit route allow-list (`/alerts`, `/map`, `/report`, `/history`, `/dashboard`, `/notifications`) and `//` / `..` rejection in `push_service.dart`. | **PASS (Static)** |

---

## 5. Required External Hardware & Environment Dependencies

1. **Android QA**: Install Flutter stable SDK, JDK 17, Android SDK 34+, and Android Emulator / physical Android device + staging `google-services.json`.
2. **iOS QA & TestFlight**: Provision a **macOS** machine with Xcode 15+, CocoaPods, Apple Developer Program signing certificate, APNs `.p8` key, `GoogleService-Info.plist`, and a physical iPhone.
