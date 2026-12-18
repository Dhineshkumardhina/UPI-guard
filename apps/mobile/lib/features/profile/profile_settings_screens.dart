import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/data/merchant_mobile_repository.dart';

/// Screen 15: Merchant Profile
class MerchantProfileScreen extends ConsumerStatefulWidget {
  const MerchantProfileScreen({super.key});

  @override
  ConsumerState<MerchantProfileScreen> createState() => _MerchantProfileScreenState();
}

class _MerchantProfileScreenState extends ConsumerState<MerchantProfileScreen> {
  String _shopName = 'Registered Shop';
  String _ownerName = 'Merchant';
  String _zone = 'T. Nagar';

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    final s = ref.read(secureStorageProvider);
    final shop = await s.readShopName();
    final owner = await s.readOwnerName();
    final zone = await s.readZone();
    if (!mounted) return;
    setState(() {
      if (shop != null && shop.isNotEmpty) _shopName = shop;
      if (owner != null && owner.isNotEmpty) _ownerName = owner;
      if (zone != null && zone.isNotEmpty) _zone = zone;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            leading: const CircleAvatar(
              backgroundColor: AppColors.primaryContainer,
              child: Icon(Icons.storefront, color: AppColors.primary),
            ),
            title: Text(_shopName, style: const TextStyle(fontWeight: FontWeight.bold)),
            subtitle: Text('$_ownerName · $_zone'),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.history),
                title: const Text('Incident History'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/history'),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.groups_outlined),
                title: const Text('Merchant Community'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/community'),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.my_location),
                title: const Text('Shop Location Setup'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/location-setup'),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.settings_outlined),
                title: const Text('Settings'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/settings'),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.lock_outline),
                title: const Text('Privacy Controls'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/privacy'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: () async {
            await ref.read(mobileRepoProvider).logout();
            if (context.mounted) context.go('/login');
          },
          icon: const Icon(Icons.logout, color: AppColors.highRisk),
          label: const Text('Sign Out', style: TextStyle(color: AppColors.highRisk)),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
        ),
      ],
    );
  }
}

/// Screen 16: Settings (Alert radius, audio chimes, EN/TA language)
class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  int _radiusM = 2000;
  bool _audioEnabled = true;
  bool _saving = false;

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(mobileRepoProvider).updateAlertSettings(
            alertRadiusM: _radiusM,
            audioAlertsEnabled: _audioEnabled,
          );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Settings synced with UPI Guard backend.')),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(languageProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('Alert Radius', style: TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          SegmentedButton<int>(
            segments: const [
              ButtonSegment(value: 1000, label: Text('1 km')),
              ButtonSegment(value: 2000, label: Text('2 km')),
              ButtonSegment(value: 5000, label: Text('5 km')),
            ],
            selected: {_radiusM},
            onSelectionChanged: (s) => setState(() => _radiusM = s.first),
          ),
          const SizedBox(height: 16),
          SwitchListTile(
            title: const Text('Counter Audio Alert Chimes'),
            subtitle: const Text('Play audible tone for severe nearby alerts'),
            value: _audioEnabled,
            onChanged: (v) => setState(() => _audioEnabled = v),
          ),
          ListTile(
            title: const Text('App Language'),
            trailing: SegmentedButton<AppLanguage>(
              segments: const [
                ButtonSegment(value: AppLanguage.en, label: Text('EN')),
                ButtonSegment(value: AppLanguage.ta, label: Text('தமிழ்')),
              ],
              selected: {lang},
              onSelectionChanged: (s) async {
                ref.read(languageProvider.notifier).state = s.first;
                await ref
                    .read(secureStorageProvider)
                    .saveLanguage(s.first == AppLanguage.ta ? 'ta' : 'en');
              },
            ),
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _saving ? null : _save,
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.primary,
              minimumSize: const Size.fromHeight(50),
            ),
            child: Text(_saving ? 'Saving...' : 'Save Settings'),
          ),
        ],
      ),
    );
  }
}

/// Screen 17: Privacy Controls
class PrivacyControlsScreen extends ConsumerStatefulWidget {
  const PrivacyControlsScreen({super.key});

  @override
  ConsumerState<PrivacyControlsScreen> createState() => _PrivacyControlsScreenState();
}

class _PrivacyControlsScreenState extends ConsumerState<PrivacyControlsScreen> {
  bool _anonymousZone = true;
  bool _saving = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Privacy Controls')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SwitchListTile(
            title: const Text('Share Generalized ~500 m Zone Only'),
            subtitle: const Text(
              'Keeps your exact shop coordinates private on community fraud maps.',
            ),
            value: _anonymousZone,
            onChanged: (v) async {
              setState(() {
                _anonymousZone = v;
                _saving = true;
              });
              try {
                await ref.read(mobileRepoProvider).updatePrivacy(shareAnonymousZone: v);
              } finally {
                if (mounted) setState(() => _saving = false);
              }
            },
          ),
          const Divider(),
          const ListTile(
            leading: Icon(Icons.security, color: AppColors.safe),
            title: Text('Automatic Credential Quarantine'),
            subtitle: Text(
              'Uploaded screenshots detected to contain UPI PINs, OTPs, or CVVs are automatically quarantined and purged within 24 hours.',
            ),
          ),
          const ListTile(
            leading: Icon(Icons.lock_clock_outlined, color: AppColors.primary),
            title: Text('Encrypted Session Storage'),
            subtitle: Text(
              'Session tokens are stored in Android EncryptedSharedPreferences / iOS Keychain and wiped immediately on sign-out.',
            ),
          ),
          if (_saving) const LinearProgressIndicator(),
        ],
      ),
    );
  }
}
