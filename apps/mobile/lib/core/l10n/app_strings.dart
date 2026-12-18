import 'package:flutter_riverpod/flutter_riverpod.dart';

enum AppLanguage { en, ta }

final languageProvider = StateProvider<AppLanguage>((ref) => AppLanguage.en);

class AppStrings {
  final AppLanguage lang;
  const AppStrings(this.lang);

  bool get isTa => lang == AppLanguage.ta;

  String get appTitle => 'UPI Guard 2.0';
  String get subtitle =>
      isTa ? 'வணிகர் பாதுகாப்பு நெட்வொர்க்' : 'Merchant Protection Network';
  String get greetingPrefix => isTa ? 'வணக்கம்' : 'Vanakkam';
  String get reportSuspiciousPayment =>
      isTa ? 'சந்தேக கட்டணத்தை புகாரளிக்கவும்' : 'Report Suspicious Payment';
  String get nearbyAlerts => isTa ? 'அருகிலுள்ள எச்சரிக்கைகள்' : 'Nearby Alerts';
  String get yourReports => isTa ? 'உங்கள் புகார்கள்' : 'Your Reports';
  String get recentNearbyAlerts =>
      isTa ? 'சமீபத்திய அருகிலுள்ள எச்சரிக்கைகள்' : 'Recent Nearby Alerts';
  String get seeAll => isTa ? 'அனைத்தும்' : 'See All';
  String get safetyTip => isTa
      ? 'பாதுகாப்பு குறிப்பு: பணம் பெற ஒருபோதும் UPI PIN அல்லது OTP பகிர வேண்டாம்.'
      : 'Safety Tip: Never share your UPI PIN or OTP to "receive" a refund.';
  String get safetyBannerTitle => isTa ? 'பாதுகாப்பு நினைவூட்டல்' : 'Safety Reminder';
  String get safetyBannerBody => isTa
      ? 'UPI PIN, OTP அல்லது வங்கி கடவுச்சொல்லை ஒருபோதும் பதிவேற்ற வேண்டாம்.'
      : 'Never upload UPI PINs, OTPs, passwords, or complete banking credentials.';
  String get settlementDisclaimer => isTa
      ? 'UPI Guard 2.0 வங்கி பணப் பரிமாற்றத்தை உறுதிப்படுத்தாது; உங்கள் வங்கி செயலியில் சரிபார்க்கவும்.'
      : 'UPI Guard 2.0 does NOT verify actual bank settlement. Always confirm credit in your own bank app or soundbox.';
  String get homeTab => isTa ? 'முகப்பு' : 'Home';
  String get alertsTab => isTa ? 'எச்சரிக்கை' : 'Alerts';
  String get reportTab => isTa ? 'புகார்' : 'Report';
  String get mapTab => isTa ? 'வரைபடம்' : 'Map';
  String get profileTab => isTa ? 'சுயவிவரம்' : 'Profile';
  String get networkError => isTa
      ? 'நெட்வொர்க் இணைப்பு தோல்வியடைந்தது. மீண்டும் முயற்சிக்கவும்.'
      : 'Network connection failed. Check your signal and tap Retry.';
  String get retry => isTa ? 'மீண்டும் முயற்சிக்கவும்' : 'Retry';
}

final stringsProvider = Provider<AppStrings>((ref) {
  return AppStrings(ref.watch(languageProvider));
});
