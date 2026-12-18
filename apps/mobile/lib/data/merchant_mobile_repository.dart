import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import 'package:upi_guard_mobile/core/network/api_client.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';

/// All mobile data flows strictly through the shared FastAPI backend (/api/v1).
class MerchantMobileRepository {
  final SharedApiClient _api;
  final SecureSessionStorage _storage;
  static const _uuid = Uuid();

  MerchantMobileRepository(this._api, this._storage);

  Future<void> loginWithPhoneOtp({
    required String phone,
    required String otpCode,
  }) async {
    final cleanPhone = phone.replaceAll(RegExp(r'\s+'), '');
    // In staging/production, exchange FirebaseAuth PhoneAuthCredential ID token.
    // In local dev/test, request signed bearer token from shared backend /auth/dev-token.
    final tok = await _api.post(
      '/auth/dev-token',
      body: {
        'subject': 'merchant:$cleanPhone',
        'role': 'merchant_owner',
        'phone': cleanPhone,
        'mfa_verified': false,
      },
    );
    final accessToken = tok['access_token']?.toString() ?? '';
    await _storage.saveSession(
      token: accessToken,
      merchantId: '',
      shopId: '',
      shopName: '',
      ownerName: '',
      zone: '',
    );

    final sess = await _api.post('/auth/session', body: const {});
    if (sess['onboarding_required'] == true) {
      await _storage.clearSession();
      throw const ApiException('No merchant account found. Please register your shop first.');
    }

    final merchant = await _api.get('/merchants/me') as Map<String, dynamic>;
    final shops = (await _api.get('/merchants/me/shops') as List<dynamic>);
    final primaryShop = shops.isNotEmpty ? shops.first as Map<String, dynamic> : <String, dynamic>{};

    await _storage.saveSession(
      token: accessToken,
      merchantId: merchant['id']?.toString() ?? '',
      shopId: primaryShop['id']?.toString() ?? '',
      shopName: primaryShop['shop_name']?.toString() ?? merchant['business_name']?.toString() ?? '',
      ownerName: merchant['owner_name']?.toString() ?? '',
      zone: primaryShop['locality']?.toString() ?? 'T. Nagar',
    );
  }

  Future<void> registerAndOnboard({
    required String fullName,
    required String shopName,
    required String category,
    required String locality,
    required String city,
    required String pinCode,
    required String phone,
    required double latitude,
    required double longitude,
    required String languageCode,
  }) async {
    final cleanPhone = phone.replaceAll(RegExp(r'\s+'), '');
    final tok = await _api.post(
      '/auth/dev-token',
      body: {
        'subject': 'merchant:$cleanPhone',
        'role': 'merchant_owner',
        'phone': cleanPhone,
        'full_name': fullName,
      },
    );
    final accessToken = tok['access_token']?.toString() ?? '';
    await _storage.saveSession(
      token: accessToken,
      merchantId: '',
      shopId: '',
      shopName: shopName,
      ownerName: fullName,
      zone: locality,
    );

    await _api.post(
      '/merchants/onboard',
      body: {
        'full_name': fullName,
        'business_name': shopName,
        'business_category': category,
        'shop_name': shopName,
        'address_line': '$locality Main Road',
        'locality': locality,
        'city': city,
        'district': city,
        'state': 'Tamil Nadu',
        'pin_code': pinCode,
        'latitude': latitude,
        'longitude': longitude,
        'zone_code': 'TN-${city.substring(0, city.length >= 3 ? 3 : city.length).toUpperCase()}-ZONE',
        'alert_radius_m': 2000,
        'preferred_language': languageCode,
      },
    );

    await loginWithPhoneOtp(phone: cleanPhone, otpCode: '000000');
  }

  Future<void> updateShopLocation({
    required double latitude,
    required double longitude,
    required String zoneCode,
    int? alertRadiusM,
  }) async {
    final shopId = await _storage.readShopId();
    if (shopId == null || shopId.isEmpty) {
      throw const ApiException('No active shop found in session.');
    }
    await _api.patch(
      '/merchants/me/shops/$shopId',
      body: {
        'latitude': latitude,
        'longitude': longitude,
        'zone_code': zoneCode,
        if (alertRadiusM != null) 'alert_radius_m': alertRadiusM,
      },
    );
  }

  Future<List<Map<String, dynamic>>> fetchNearbyAlerts({
    required double latitude,
    required double longitude,
  }) async {
    final res = await _api.get(
      '/alerts/nearby',
      queryParameters: {'latitude': latitude, 'longitude': longitude},
    );
    return (res as List<dynamic>).cast<Map<String, dynamic>>();
  }

  Future<List<Map<String, dynamic>>> fetchMyIncidents() async {
    final res = await _api.get('/incidents');
    return (res as List<dynamic>).cast<Map<String, dynamic>>();
  }

  Future<List<Map<String, dynamic>>> fetchGeoClusters({
    required double latitude,
    required double longitude,
  }) async {
    final res = await _api.get(
      '/geo/clusters',
      queryParameters: {'latitude': latitude, 'longitude': longitude},
    ) as Map<String, dynamic>;
    return ((res['features'] as List<dynamic>?) ?? const []).cast<Map<String, dynamic>>();
  }

  Future<Map<String, dynamic>> submitIncident({
    required String categoryCode,
    required String scamTechnique,
    required String description,
    required double latitude,
    required double longitude,
    required String zoneCode,
    int? amountPaise,
    String? utrReference,
  }) async {
    final shopId = await _storage.readShopId();
    if (shopId == null || shopId.isEmpty) {
      throw const ApiException('Shop profile required before submitting a report.');
    }
    return _api.post(
      '/incidents',
      idempotencyKey: _uuid.v4(),
      body: {
        'shop_id': shopId,
        'category_code': categoryCode,
        'scam_technique': scamTechnique,
        'occurred_at': DateTime.now().toUtc().toIso8601String(),
        'amount_paise': amountPaise,
        'utr_reference': (utrReference != null && utrReference.isNotEmpty) ? utrReference : null,
        'description': description,
        'latitude': latitude,
        'longitude': longitude,
        'zone_code': zoneCode,
      },
    );
  }

  Future<Map<String, dynamic>> uploadEvidenceMetadata({
    required String incidentId,
    required String mimeType,
    required int sizeBytes,
    required String sha256Hex,
    required String fileHeaderHex,
  }) async {
    final slot = await _api.post(
      '/incidents/$incidentId/evidence/upload-url',
      body: {
        'mime_type': mimeType,
        'size_bytes': sizeBytes,
        'sha256_hash': sha256Hex,
      },
    );
    final evidenceId = slot['evidence_id'].toString();
    return _api.post(
      '/incidents/$incidentId/evidence/$evidenceId/complete',
      body: {
        'file_header_hex': fileHeaderHex,
        'sensitive_data_detected': false,
      },
    );
  }

  Future<void> updatePrivacy({required bool shareAnonymousZone}) async {
    await _api.patch('/merchants/me', body: {'share_anonymous_zone': shareAnonymousZone});
  }

  Future<void> updateAlertSettings({
    required int alertRadiusM,
    required bool audioAlertsEnabled,
  }) async {
    final shopId = await _storage.readShopId();
    if (shopId == null || shopId.isEmpty) return;
    await _api.patch(
      '/merchants/me/shops/$shopId',
      body: {
        'alert_radius_m': alertRadiusM,
        'audio_alerts_enabled': audioAlertsEnabled,
      },
    );
  }

  Future<void> logout() async {
    final deviceId = await _storage.readDeviceId();
    if (deviceId != null && deviceId.isNotEmpty) {
      try {
        await _api.delete('/auth/devices/$deviceId');
      } catch (_) {
        // Proceed with local secure storage wipe even if offline
      }
    }
    await _storage.clearSession();
  }
}

final mobileRepoProvider = Provider<MerchantMobileRepository>((ref) {
  return MerchantMobileRepository(
    ref.watch(apiClientProvider),
    ref.watch(secureStorageProvider),
  );
});
