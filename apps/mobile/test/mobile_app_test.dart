import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/notifications/push_service.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/features/onboarding/onboarding_screens.dart';

void main() {
  test('AppStrings provides both English and Tamil translations', () {
    const en = AppStrings(AppLanguage.en);
    const ta = AppStrings(AppLanguage.ta);
    expect(en.greetingPrefix, 'Vanakkam');
    expect(ta.greetingPrefix, 'வணக்கம்');
    expect(en.settlementDisclaimer, contains('does NOT verify actual bank settlement'));
    expect(ta.settlementDisclaimer, contains('உறுதிப்படுத்தாது'));
  });

  test('PushNotificationService extracts deep link routes from FCM payloads', () {
    expect(
      PushNotificationService.extractDeepLinkPath({'alert_id': 'alt-901'}),
      '/alerts/alt-901',
    );
    expect(
      PushNotificationService.extractDeepLinkPath({'route': '/map'}),
      '/map',
    );
    expect(
      PushNotificationService.extractDeepLinkPath({'other': 'value'}),
      isNull,
    );
  });

  testWidgets('LanguageSelectionScreen renders EN and Tamil choices', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: buildAppTheme(),
          home: const LanguageSelectionScreen(),
        ),
      ),
    );
    expect(find.text('English'), findsOneWidget);
    expect(find.text('தமிழ் (Tamil)'), findsOneWidget);
  });
}
