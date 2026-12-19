import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SecureSessionStorage {
  static const _tokenKey = 'upi_guard_jwt';
  static const _merchantIdKey = 'upi_guard_merchant_id';
  static const _shopIdKey = 'upi_guard_shop_id';
  static const _shopNameKey = 'upi_guard_shop_name';
  static const _ownerNameKey = 'upi_guard_owner_name';
  static const _zoneKey = 'upi_guard_zone';
  static const _langKey = 'upi_guard_lang';
  static const _onboardedKey = 'upi_guard_onboarded';
  static const _deviceIdKey = 'upi_guard_device_id';

  final FlutterSecureStorage _storage;

  SecureSessionStorage({FlutterSecureStorage? storage})
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
              iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
            );

  Future<void> saveSession({
    required String token,
    required String merchantId,
    required String shopId,
    required String shopName,
    required String ownerName,
    required String zone,
  }) async {
    await Future.wait([
      _storage.write(key: _tokenKey, value: token),
      _storage.write(key: _merchantIdKey, value: merchantId),
      _storage.write(key: _shopIdKey, value: shopId),
      _storage.write(key: _shopNameKey, value: shopName),
      _storage.write(key: _ownerNameKey, value: ownerName),
      _storage.write(key: _zoneKey, value: zone),
    ]);
  }

  Future<String?> readToken() => _storage.read(key: _tokenKey);
  Future<String?> readMerchantId() => _storage.read(key: _merchantIdKey);
  Future<String?> readShopId() => _storage.read(key: _shopIdKey);
  Future<String?> readShopName() => _storage.read(key: _shopNameKey);
  Future<String?> readOwnerName() => _storage.read(key: _ownerNameKey);
  Future<String?> readZone() => _storage.read(key: _zoneKey);
  Future<String?> readLanguage() => _storage.read(key: _langKey);
  Future<String?> readDeviceId() => _storage.read(key: _deviceIdKey);

  Future<void> saveLanguage(String code) => _storage.write(key: _langKey, value: code);
  Future<void> saveDeviceId(String id) => _storage.write(key: _deviceIdKey, value: id);

  Future<bool> hasCompletedOnboarding() async {
    return (await _storage.read(key: _onboardedKey)) == 'true';
  }

  Future<void> markOnboardingComplete() => _storage.write(key: _onboardedKey, value: 'true');

  Future<void> clearSession() async {
    await Future.wait([
      _storage.delete(key: _tokenKey),
      _storage.delete(key: _merchantIdKey),
      _storage.delete(key: _shopIdKey),
      _storage.delete(key: _shopNameKey),
      _storage.delete(key: _ownerNameKey),
      _storage.delete(key: _zoneKey),
      _storage.delete(key: _deviceIdKey),
    ]);
  }
}

final secureStorageProvider = Provider<SecureSessionStorage>((ref) {
  return SecureSessionStorage();
});
