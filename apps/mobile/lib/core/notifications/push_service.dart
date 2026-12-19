import 'dart:io';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:upi_guard_mobile/core/network/api_client.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';

class PushNotificationService {
  final SharedApiClient _api;
  final SecureSessionStorage _storage;

  PushNotificationService(this._api, this._storage);

  /// Requests OS notification permission and registers FCM token with shared backend.
  Future<AuthorizationStatus> requestPermissionAndSyncToken() async {
    final messaging = FirebaseMessaging.instance;
    final settings = await messaging.requestPermission(
      alert: true,
      badge: true,
      sound: true,
      criticalAlert: false,
    );

    if (settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional) {
      final token = await messaging.getToken();
      if (token != null && token.isNotEmpty) {
        final platform = Platform.isIOS ? 'ios' : 'android';
        final resp = await _api.post(
          '/auth/devices',
          body: {
            'fcm_token': token,
            'platform': platform,
            'app_version': '2.0.0',
          },
        );
        final deviceId = resp['id']?.toString();
        if (deviceId != null) {
          await _storage.saveDeviceId(deviceId);
        }
      }
    }
    return settings.authorizationStatus;
  }

  static const _allowedRoutePrefixes = <String>[
    '/alerts',
    '/map',
    '/report',
    '/history',
    '/dashboard',
    '/notifications',
  ];

  /// Extracts a strictly allow-listed GoRouter deep-link path from an FCM RemoteMessage payload.
  static String? extractDeepLinkPath(Map<String, dynamic> data) {
    final alertId = data['alert_id']?.toString().trim();
    if (alertId != null && RegExp(r'^[a-zA-Z0-9_-]{4,64}$').hasMatch(alertId)) {
      return '/alerts/$alertId';
    }
    final route = data['route']?.toString().trim();
    if (route != null &&
        route.startsWith('/') &&
        !route.startsWith('//') &&
        !route.contains('..') &&
        _allowedRoutePrefixes.any((prefix) => route == prefix || route.startsWith('$prefix/'))) {
      return route;
    }
    return null;
  }
}

final pushServiceProvider = Provider<PushNotificationService>((ref) {
  return PushNotificationService(
    ref.watch(apiClientProvider),
    ref.watch(secureStorageProvider),
  );
});
