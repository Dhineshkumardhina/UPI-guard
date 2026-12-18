import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/notifications/push_service.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/router/app_router.dart';

@pragma('vm:entry-point')
Future<void> _firebaseBackgroundHandler(RemoteMessage message) async {
  // Background FCM payload handler (Android & iOS)
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await Firebase.initializeApp();
    FirebaseMessaging.onBackgroundMessage(_firebaseBackgroundHandler);
  } catch (_) {
    // Allows running local dev builds before google-services.json / GoogleService-Info.plist is added
  }
  runApp(const ProviderScope(child: UpiGuardMobileApp()));
}

class UpiGuardMobileApp extends ConsumerStatefulWidget {
  const UpiGuardMobileApp({super.key});

  @override
  ConsumerState<UpiGuardMobileApp> createState() => _UpiGuardMobileAppState();
}

class _UpiGuardMobileAppState extends ConsumerState<UpiGuardMobileApp> {
  @override
  void initState() {
    super.initState();
    _setupFcmDeepLinkListeners();
  }

  void _setupFcmDeepLinkListeners() {
    try {
      FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
        final path = PushNotificationService.extractDeepLinkPath(message.data);
        if (path != null && mounted) {
          ref.read(appRouterProvider).push(path);
        }
      });
    } catch (_) {
      // Ignore if Firebase is not configured in local dev environment
    }
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    final lang = ref.watch(languageProvider);

    return MaterialApp.router(
      title: 'UPI Guard 2.0',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      locale: Locale(lang == AppLanguage.ta ? 'ta' : 'en'),
      supportedLocales: const [Locale('en'), Locale('ta')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      routerConfig: router,
    );
  }
}
