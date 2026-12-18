import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:upi_guard_mobile/features/alerts/alerts_and_map_screens.dart';
import 'package:upi_guard_mobile/features/auth/auth_screens.dart';
import 'package:upi_guard_mobile/features/dashboard/dashboard_screen.dart';
import 'package:upi_guard_mobile/features/onboarding/onboarding_screens.dart';
import 'package:upi_guard_mobile/features/profile/profile_settings_screens.dart';
import 'package:upi_guard_mobile/features/reporting/reporting_screens.dart';
import 'package:upi_guard_mobile/shared/mobile_shell.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/splash',
    routes: [
      GoRoute(path: '/splash', builder: (_, __) => const SplashScreen()),
      GoRoute(path: '/language', builder: (_, __) => const LanguageSelectionScreen()),
      GoRoute(path: '/onboarding', builder: (_, __) => const OnboardingScreen()),
      GoRoute(path: '/register', builder: (_, __) => const MerchantRegisterScreen()),
      GoRoute(path: '/login', builder: (_, __) => const OtpLoginScreen()),
      GoRoute(path: '/location-setup', builder: (_, __) => const ShopLocationSetupScreen()),

      // Bottom-nav primary merchant shell (Home, Alerts, Map, Profile)
      ShellRoute(
        builder: (context, state, child) {
          final loc = state.uri.path;
          final idx = loc.startsWith('/alerts')
              ? 1
              : loc.startsWith('/map')
                  ? 3
                  : loc.startsWith('/profile')
                      ? 4
                      : 0;
          return MobileNavShell(currentIndex: idx, child: child);
        },
        routes: [
          GoRoute(path: '/home', builder: (_, __) => const MerchantDashboardScreen()),
          GoRoute(path: '/alerts', builder: (_, __) => const NearbyAlertsScreen()),
          GoRoute(
            path: '/alerts/:alertId',
            builder: (_, state) =>
                NearbyAlertsScreen(highlightAlertId: state.pathParameters['alertId']),
          ),
          GoRoute(path: '/map', builder: (_, __) => const FraudMapScreen()),
          GoRoute(path: '/profile', builder: (_, __) => const MerchantProfileScreen()),
        ],
      ),

      // Dedicated modal / stack routes (also deep-linkable)
      GoRoute(path: '/report', builder: (_, __) => const FraudReportScreen()),
      GoRoute(
        path: '/report/:incidentId/evidence',
        builder: (_, state) =>
            EvidenceUploadScreen(incidentId: state.pathParameters['incidentId'] ?? ''),
      ),
      GoRoute(path: '/history', builder: (_, __) => const IncidentHistoryScreen()),
      GoRoute(path: '/community', builder: (_, __) => const MerchantCommunityScreen()),
      GoRoute(path: '/notifications', builder: (_, __) => const NotificationsScreen()),
      GoRoute(path: '/settings', builder: (_, __) => const SettingsScreen()),
      GoRoute(path: '/privacy', builder: (_, __) => const PrivacyControlsScreen()),
    ],
  );
});
