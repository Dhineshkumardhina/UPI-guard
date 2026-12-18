# UPI Guard 2.0 — Mobile Application (`apps/mobile`)

## Boundary & Responsibilities
Cross-platform native mobile application targeting **Android** and **iOS** for Indian small merchants at the shop counter.

- **Stack**: Flutter, Dart.
- **Core Capabilities**:
  - Low-latency incident reporting (camera/gallery screenshot capture, offline report queue with background sync).
  - Real-time hyperlocal push alerts via Firebase Cloud Messaging (FCM) with audible alert patterns.
  - Counter-side UTR format pre-check and nearby scam advisories.
  - Bilingual English (`en`) and Tamil (`ta`) localization.
- **Auth**: Firebase Authentication (Phone OTP / Google Sign-In) with ID token verification in `services/api`.
- **Storage**: Evidence media uploaded via signed URLs issued by `services/api` to Supabase Storage.

## Platform Requirements (Android & iOS)
- **Android**: Firebase `google-services.json` (excluded from Git), notification channels for high-priority fraud alerts, scoped storage permissions, foreground/background FCM handlers.
- **iOS**: Firebase `GoogleService-Info.plist` (excluded from Git), APNs capability + Push Notifications entitlement, camera/photo library usage descriptions in `Info.plist`.
- **Configuration Injection**: Compile-time `--dart-define-from-file` per flavor (`dev`, `staging`, `prod`). Never commit signing keys (`.jks`, `.p12`, `.mobileprovision`) or Firebase secret configs.

## Planned Internal Structure
```text
apps/mobile/
├── android/                # Android Gradle config & manifest
├── ios/                    # iOS Xcode project & entitlements
├── lib/
│   ├── core/               # Config, networking (Dio), auth interceptors, local cache, i18n
│   ├── features/           # Domain modules (auth, alerts, report, map, profile, offline_queue)
│   └── main.dart
├── test/                   # Unit and widget tests
├── integration_test/       # On-device / emulator E2E flows
├── .env.example
└── pubspec.yaml
```

## Environment Variables
See [`apps/mobile/.env.example`](./.env.example) and [`docs/ENVIRONMENT_VARIABLES.md`](../../docs/ENVIRONMENT_VARIABLES.md).
