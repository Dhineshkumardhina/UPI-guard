import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:permission_handler/permission_handler.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/notifications/push_service.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/data/merchant_mobile_repository.dart';

/// Screen 10: Nearby Alerts (supports deep link /alerts/:alertId)
class NearbyAlertsScreen extends ConsumerStatefulWidget {
  final String? highlightAlertId;
  const NearbyAlertsScreen({super.key, this.highlightAlertId});

  @override
  ConsumerState<NearbyAlertsScreen> createState() => _NearbyAlertsScreenState();
}

class _NearbyAlertsScreenState extends ConsumerState<NearbyAlertsScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _alerts = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref
          .read(mobileRepoProvider)
          .fetchNearbyAlerts(latitude: 13.0418, longitude: 80.2341);
      if (!mounted) return;
      setState(() {
        _alerts = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isTa = ref.watch(languageProvider) == AppLanguage.ta;
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(_error!, textAlign: TextAlign.center),
            const SizedBox(height: 10),
            FilledButton(onPressed: _load, child: const Text('Retry')),
          ],
        ),
      );
    }
    if (_alerts.isEmpty) {
      return const Center(
        child: Text('No active hyperlocal alerts in your zone right now.'),
      );
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: _alerts.length,
        itemBuilder: (context, idx) {
          final a = _alerts[idx];
          final highlighted = widget.highlightAlertId == a['id']?.toString();
          final title = isTa ? (a['title_ta'] ?? a['title_en']) : a['title_en'];
          final body = isTa ? (a['body_ta'] ?? a['body_en']) : a['body_en'];
          return Card(
            color: highlighted ? AppColors.primaryContainer : AppColors.surfaceCard,
            margin: const EdgeInsets.only(bottom: 12),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        a['zone_code']?.toString() ?? 'Zone',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primary,
                        ),
                      ),
                      Text(
                        (a['severity']?.toString() ?? 'advisory').toUpperCase(),
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: AppColors.highRisk,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    title?.toString() ?? 'Fraud Alert',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    body?.toString() ?? '',
                    style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

/// Screen 11: Fraud Intelligence Map (renders shared PostGIS /geo/clusters GeoJSON)
class FraudMapScreen extends ConsumerStatefulWidget {
  const FraudMapScreen({super.key});

  @override
  ConsumerState<FraudMapScreen> createState() => _FraudMapScreenState();
}

class _FraudMapScreenState extends ConsumerState<FraudMapScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _features = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref
          .read(mobileRepoProvider)
          .fetchGeoClusters(latitude: 13.0418, longitude: 80.2341);
      if (!mounted) return;
      setState(() {
        _features = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(_error!),
            TextButton(onPressed: _load, child: const Text('Retry')),
          ],
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text(
          'Fraud Intelligence Map',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 4),
        const Text(
          'Coordinates generalized to ~500 m privacy zones. Exact shop addresses are never exposed.',
          style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
        ),
        const SizedBox(height: 14),
        Container(
          height: 200,
          decoration: BoxDecoration(
            color: AppColors.surfaceSecondary,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.outlineVariant),
          ),
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.hub_outlined, size: 40, color: AppColors.primary),
                const SizedBox(height: 8),
                Text(
                  '${_features.length} Active PostGIS Zone Cluster(s)',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        if (_features.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: Text('No active fraud clusters detected in your radius.'),
            ),
          )
        else
          ..._features.map((f) {
            final props = (f['properties'] as Map<String, dynamic>?) ?? const {};
            return Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: ListTile(
                leading: const CircleAvatar(
                  backgroundColor: AppColors.highRiskContainer,
                  child: Icon(Icons.location_on, color: AppColors.highRisk),
                ),
                title: Text(
                  props['zone_code']?.toString() ?? 'Zone Cluster',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                subtitle: Text(
                  '${props['incident_count'] ?? 0} reports · ${props['independent_merchant_count'] ?? 0} shops · ${props['radius_meters'] ?? 1500} m',
                ),
              ),
            );
          }),
      ],
    );
  }
}

/// Screen 12: Incident History
class IncidentHistoryScreen extends ConsumerStatefulWidget {
  const IncidentHistoryScreen({super.key});

  @override
  ConsumerState<IncidentHistoryScreen> createState() => _IncidentHistoryScreenState();
}

class _IncidentHistoryScreenState extends ConsumerState<IncidentHistoryScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(mobileRepoProvider).fetchMyIncidents();
      if (!mounted) return;
      setState(() {
        _items = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Incident History')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _items.isEmpty
                  ? const Center(child: Text('No incident reports submitted by your shop yet.'))
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: _items.length,
                      itemBuilder: (context, idx) {
                        final inc = _items[idx];
                        return Card(
                          margin: const EdgeInsets.only(bottom: 10),
                          child: ListTile(
                            title: Text(
                              inc['scam_technique']?.toString() ?? 'Reported Incident',
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                            subtitle: Text(
                              '${inc['zone_code']} · Status: ${inc['status']}',
                            ),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () => context.push('/report/${inc['id']}/evidence'),
                          ),
                        );
                      },
                    ),
    );
  }
}

/// Screen 13: Merchant Community
class MerchantCommunityScreen extends ConsumerWidget {
  const MerchantCommunityScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(stringsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Merchant Community')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.deepNavy,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Privacy-First Merchant Protection',
                  style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold),
                ),
                SizedBox(height: 6),
                Text(
                  'Community advisories share anonymized scam techniques across local shops without exposing customer names or exact shop addresses.',
                  style: TextStyle(color: Color(0xFFCBD5E1), fontSize: 13),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Card(
            child: ListTile(
              leading: const Icon(Icons.verified_user_outlined, color: AppColors.safe),
              title: const Text('Counter Verification Rule'),
              subtitle: Text(s.settlementDisclaimer),
            ),
          ),
          const SizedBox(height: 10),
          Card(
            child: ListTile(
              leading: const Icon(Icons.qr_code_scanner, color: AppColors.primary),
              title: const Text('Daily QR Standee Check'),
              subtitle: const Text(
                'Inspect your counter QR sticker each morning to prevent third-party sticker swap scams.',
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Screen 14: Notifications & Push Permission Management
class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  String _pushStatus = 'Tap below to enable hyperlocal FCM push alerts';
  bool _denied = false;

  Future<void> _enablePush() async {
    try {
      final status = await ref.read(pushServiceProvider).requestPermissionAndSyncToken();
      if (!mounted) return;
      setState(() {
        _denied = status == AuthorizationStatus.denied;
        _pushStatus = _denied
            ? 'Notification permission denied. Enable notifications in OS Settings for counter alerts.'
            : 'FCM push alerts enabled and synced with UPI Guard backend.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _pushStatus = 'Push setup pending Firebase config: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Firebase Cloud Messaging (FCM)',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 6),
                    Text(_pushStatus, style: const TextStyle(color: AppColors.textSecondary)),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      onPressed: _enablePush,
                      icon: const Icon(Icons.notifications_active),
                      label: const Text('Enable & Sync Push Alerts'),
                    ),
                    if (_denied)
                      TextButton(
                        onPressed: openAppSettings,
                        child: const Text('Open OS Notification Settings'),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
