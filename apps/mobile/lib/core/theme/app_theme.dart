import 'package:flutter/material.dart';

class AppColors {
  static const Color deepNavy = Color(0xFF0F172A);
  static const Color primary = Color(0xFF2563EB);
  static const Color primaryContainer = Color(0xFFEEF0FF);
  static const Color onPrimaryContainer = Color(0xFF002A78);
  static const Color secondary = Color(0xFF3B82F6);
  static const Color surface = Color(0xFFF8FAFC);
  static const Color surfaceCard = Color(0xFFFFFFFF);
  static const Color surfaceSecondary = Color(0xFFF1F5F9);
  static const Color textPrimary = Color(0xFF0F172A);
  static const Color textSecondary = Color(0xFF64748B);
  static const Color outline = Color(0xFFCBD5E1);
  static const Color outlineVariant = Color(0xFFE2E8F0);
  static const Color safe = Color(0xFF16A34A);
  static const Color safeContainer = Color(0xFFDCFCE7);
  static const Color onSafeContainer = Color(0xFF005320);
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningContainer = Color(0xFFFFEEDE);
  static const Color onWarningContainer = Color(0xFF653E00);
  static const Color highRisk = Color(0xFFDC2626);
  static const Color highRiskContainer = Color(0xFFFFEDEA);
  static const Color onHighRiskContainer = Color(0xFF93000B);
  static const Color info = Color(0xFF0EA5E9);
  static const Color infoContainer = Color(0xFFE5F2FF);
  static const Color onInfoContainer = Color(0xFF004C6E);
}

ThemeData buildAppTheme() {
  return ThemeData(
    useMaterial3: true,
    scaffoldBackgroundColor: AppColors.surface,
    colorScheme: const ColorScheme.light(
      primary: AppColors.primary,
      secondary: AppColors.secondary,
      surface: AppColors.surfaceCard,
      error: AppColors.highRisk,
      onPrimary: Colors.white,
      onSurface: AppColors.textPrimary,
      onError: Colors.white,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.surfaceCard,
      foregroundColor: AppColors.textPrimary,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: AppColors.surfaceCard,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: AppColors.outlineVariant),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surfaceCard,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: AppColors.outline),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: AppColors.outline),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: AppColors.primary, width: 1.5),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
  );
}
