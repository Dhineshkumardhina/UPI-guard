import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import 'package:upi_guard_mobile/core/config/app_config.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;
  final bool isNetworkError;

  const ApiException(this.message, {this.statusCode, this.isNetworkError = false});

  @override
  String toString() => message;
}

/// Shared backend API client (/api/v1).
/// Never maintains a separate mobile-only fraud database.
class SharedApiClient {
  final Dio _dio;
  final SecureSessionStorage _storage;
  static const _uuid = Uuid();

  SharedApiClient({
    required SecureSessionStorage storage,
    Dio? dio,
  })  : _storage = storage,
        _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: AppConfig.apiBaseUrl,
                connectTimeout: const Duration(seconds: 12),
                receiveTimeout: const Duration(seconds: 15),
                headers: {'Content-Type': 'application/json'},
              ),
            ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.readToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          options.headers['X-Request-ID'] = _uuid.v4();
          handler.next(options);
        },
      ),
    );
  }

  ApiException _mapError(DioException e) {
    if (e.type == DioExceptionType.connectionError ||
        e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout) {
      return const ApiException(
        'Unable to reach UPI Guard server. Please check your internet connection.',
        isNetworkError: true,
      );
    }
    final data = e.response?.data;
    if (data is Map<String, dynamic> && data['detail'] is String) {
      return ApiException(
        data['detail'] as String,
        statusCode: e.response?.statusCode,
      );
    }
    return ApiException(
      'Request failed (${e.response?.statusCode ?? 'unknown'}).',
      statusCode: e.response?.statusCode,
    );
  }

  Future<Map<String, dynamic>> post(
    String path, {
    required Map<String, dynamic> body,
    String? idempotencyKey,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        path,
        data: body,
        options: idempotencyKey != null
            ? Options(headers: {'Idempotency-Key': idempotencyKey})
            : null,
      );
      return res.data ?? <String, dynamic>{};
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<dynamic> get(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async {
    try {
      final res = await _dio.get<dynamic>(path, queryParameters: queryParameters);
      return res.data;
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> patch(
    String path, {
    required Map<String, dynamic> body,
  }) async {
    try {
      final res = await _dio.patch<Map<String, dynamic>>(path, data: body);
      return res.data ?? <String, dynamic>{};
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<void> delete(String path) async {
    try {
      await _dio.delete<void>(path);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }
}

final apiClientProvider = Provider<SharedApiClient>((ref) {
  return SharedApiClient(storage: ref.watch(secureStorageProvider));
});
