import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';

/// Screen 1: Splash Screen
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final storage = ref.read(secureStorageProvider);
    final savedLang = await storage.readLanguage();
    if (savedLang == 'ta') {
      ref.read(languageProvider.notifier).state = AppLanguage.ta;
    }
    final token = await storage.readToken();
    final onboarded = await storage.hasCompletedOnboarding();

    await Future<void>.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;
    if (token != null && token.isNotEmpty) {
      context.go('/home');
    } else if (!onboarded) {
      context.go('/language');
    } else {
      context.go('/login');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.deepNavy,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(
                color: AppColors.primary,
                borderRadius: BorderRadius.circular(18),
              ),
              child: const Icon(Icons.shield_outlined, color: Colors.white, size: 40),
            ),
            const SizedBox(height: 18),
            const Text(
              'UPI Guard 2.0',
              style: TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 6),
            const Text(
              'Collaborative Hyperlocal Fraud Intelligence',
              style: TextStyle(color: Color(0xFF94A3B8), fontSize: 13),
            ),
            const SizedBox(height: 28),
            const CircularProgressIndicator(color: Colors.white),
          ],
        ),
      ),
    );
  }
}

/// Screen 3: Language Selection (English & Tamil)
class LanguageSelectionScreen extends ConsumerWidget {
  const LanguageSelectionScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final current = ref.watch(languageProvider);
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Spacer(),
              const Icon(Icons.translate, size: 48, color: AppColors.primary),
              const SizedBox(height: 16),
              const Text(
                'Choose Your Language\nஉங்கள் மொழியைத் தேர்ந்தெடுக்கவும்',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 24),
              _LanguageTile(
                title: 'English',
                subtitle: 'Continue in simple English',
                selected: current == AppLanguage.en,
                onTap: () => ref.read(languageProvider.notifier).state = AppLanguage.en,
              ),
              const SizedBox(height: 12),
              _LanguageTile(
                title: 'தமிழ் (Tamil)',
                subtitle: 'எளிய தமிழில் தொடரவும்',
                selected: current == AppLanguage.ta,
                onTap: () => ref.read(languageProvider.notifier).state = AppLanguage.ta,
              ),
              const Spacer(),
              FilledButton(
                onPressed: () async {
                  await ref
                      .read(secureStorageProvider)
                      .saveLanguage(current == AppLanguage.ta ? 'ta' : 'en');
                  if (context.mounted) context.go('/onboarding');
                },
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  minimumSize: const Size.fromHeight(50),
                ),
                child: Text(current == AppLanguage.ta ? 'தொடரவும்' : 'Continue'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _LanguageTile extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  const _LanguageTile({
    required this.title,
    required this.subtitle,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: selected ? AppColors.primaryContainer : AppColors.surfaceCard,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? AppColors.primary : AppColors.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                  Text(subtitle, style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                ],
              ),
            ),
            Icon(
              selected ? Icons.check_circle : Icons.radio_button_unchecked,
              color: selected ? AppColors.primary : AppColors.outline,
            ),
          ],
        ),
      ),
    );
  }
}

/// Screen 2: Onboarding
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  int _page = 0;

  @override
  Widget build(BuildContext context) {
    final isTa = ref.watch(languageProvider) == AppLanguage.ta;
    final slides = [
      (
        Icons.report_gmailerrorred_outlined,
        isTa ? '60 வினாடிகளில் புகாரளிக்கவும்' : 'Report Scams in 60 Seconds',
        isTa
            ? 'போலி UPI ஸ்கிரீன்ஷாட் அல்லது வராத கட்டணங்களை எளிதாக பதிவு செய்யுங்கள்.'
            : 'Log fake payment screenshots or unreceived UPI claims with guided counter steps.',
      ),
      (
        Icons.notifications_active_outlined,
        isTa ? 'அருகிலுள்ள கடைகளுக்கு எச்சரிக்கை' : 'Hyperlocal Merchant Alerts',
        isTa
            ? 'உங்கள் 1–5 கி.மீ சுற்றளவில் உள்ள போலி கட்டண எச்சரிக்கைகளை உடனடியாக பெறுங்கள்.'
            : 'Receive verified scam advisories within 1–5 km of your shop without exposing private addresses.',
      ),
      (
        Icons.lock_outline,
        isTa ? 'வங்கி கடவுச்சொல் தேவையில்லை' : 'Privacy First — No Bank Login',
        isTa
            ? 'UPI PIN, OTP அல்லது வங்கி கணக்கு விவரங்களை ஒருபோதும் கேட்க மாட்டோம்.'
            : 'UPI Guard never asks for your UPI PIN, OTP, or bank password.',
      ),
    ];

    final current = slides[_page];
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () async {
                    await ref.read(secureStorageProvider).markOnboardingComplete();
                    if (context.mounted) context.go('/login');
                  },
                  child: Text(isTa ? 'தவிர்' : 'Skip'),
                ),
              ),
              const Spacer(),
              Icon(current.$1, size: 64, color: AppColors.primary),
              const SizedBox(height: 24),
              Text(
                current.$2,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 12),
              Text(
                current.$3,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 15, color: AppColors.textSecondary),
              ),
              const Spacer(),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  slides.length,
                  (i) => Container(
                    margin: const EdgeInsets.symmetric(horizontal: 4),
                    width: i == _page ? 24 : 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: i == _page ? AppColors.primary : AppColors.outline,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 24),
              FilledButton(
                onPressed: () async {
                  if (_page < slides.length - 1) {
                    setState(() => _page++);
                  } else {
                    await ref.read(secureStorageProvider).markOnboardingComplete();
                    if (context.mounted) context.go('/register');
                  }
                },
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  minimumSize: const Size.fromHeight(50),
                ),
                child: Text(
                  _page < slides.length - 1
                      ? (isTa ? 'அடுத்து' : 'Next')
                      : (isTa ? 'கடையை பதிவு செய்க' : 'Register Your Shop'),
                ),
              ),
              const SizedBox(height: 10),
              OutlinedButton(
                onPressed: () async {
                  await ref.read(secureStorageProvider).markOnboardingComplete();
                  if (context.mounted) context.go('/login');
                },
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                child: Text(isTa ? 'ஏற்கனவே கணக்கு உள்ளது? உள்நுழைக' : 'Already Registered? OTP Login'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
