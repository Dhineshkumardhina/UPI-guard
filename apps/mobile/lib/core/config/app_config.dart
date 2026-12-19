import 'dart:io';

class AppConfig {
  static const String appEnv = String.fromEnvironment('APP_ENV', defaultValue: 'development');

  static String get apiBaseUrl {
    const defined = String.fromEnvironment('API_BASE_URL');
    final url = defined.isNotEmpty
        ? defined.trim()
        : (Platform.isAndroid ? 'http://10.0.2.2:8000/api/v1' : 'http://127.0.0.1:8000/api/v1');

    if (appEnv != 'development' && !url.startsWith('https://')) {
      throw StateError(
        'Insecure cleartext API_BASE_URL is forbidden when APP_ENV=$appEnv. Use HTTPS.',
      );
    }
    return url;
  }
}
