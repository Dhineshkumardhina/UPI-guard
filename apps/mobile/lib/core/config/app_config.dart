import 'dart:io';

class AppConfig {
  static const String appEnv = String.fromEnvironment('APP_ENV', defaultValue: 'development');

  static String get apiBaseUrl {
    const defined = String.fromEnvironment('API_BASE_URL');
    if (defined.isNotEmpty) return defined;
    // Android emulator routes host localhost via 10.0.2.2; iOS simulator uses 127.0.0.1
    if (Platform.isAndroid) return 'http://10.0.2.2:8000/api/v1';
    return 'http://127.0.0.1:8000/api/v1';
  }
}
