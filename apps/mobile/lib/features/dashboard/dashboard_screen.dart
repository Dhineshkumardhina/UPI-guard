import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/data/merchant_mobile_repository.dart';

/// Screen 7: Merchant Home Dashboard (Pixel-faithful to Stitch Merchant_Mobile___Home_Dashboard.html)
class MerchantDashboardScreen extends ConsumerStatefulWidget {
  const MerchantDashboardScreen({super.key});

  @override
  ConsumerState<MerchantDashboardScreen> createState() => _MerchantDashboardScreenState();
}

class _MerchantDashboardScreenState extends ConsumerState<MerchantDashboardScreen> {
  bool _loading = true;
  String? _error;
  String _ownerName = 'Merchant';
  String _shopName = 'Your Shop';
  List<Map<String, dynamic>> _alerts = const [];
  List<Map<String, dynamic>> _incidents = const [];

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
      final storage = ref.read(secureStorageProvider);
      final owner = await storage.readOwnerName();
      final shop = await storage.readShopName();
      final repo = ref.read(mobileRepoProvider);
      final alerts = await repo.fetchNearbyAlerts(latitude: 13.0418, longitude: 80.2341);
      final incidents = await repo.fetchMyIncidents();
      if (!mounted) return;
      setState(() {
        _ownerName = (owner != null && owner.isNotEmpty) ? owner.split(' ').first : 'Merchant';
        _shopName = (shop != null && shop.isNotEmpty) ? shop : 'Registered Shop';
        _alerts = alerts;
        _incidents = incidents;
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
    final s = ref.watch(stringsProvider);

    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null)
            Card(
              color: AppColors.highRiskContainer,
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    const Icon(Icons.wifi_off, color: AppColors.onHighRiskContainer),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        _error!,
                        style: const TextStyle(color: AppColors.onHighRiskContainer, fontSize: 13),
                      ),
                    ),
                    TextButton(onPressed: _load, child: Text(s.retry)),
                  ],
                ),
              ),
            ),

          // Welcome & Risk Card (Stitch parity)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${s.greetingPrefix}, $_ownerName!',
                              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                            ),
                            Text(
                              _shopName,
                              style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: _alerts.isNotEmpty
                              ? AppColors.warningContainer
                              : AppColors.safeContainer,
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Text(
                          _alerts.isNotEmpty ? 'Elevated Risk' : 'Normal',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: _alerts.isNotEmpty
                                ? AppColors.onWarningContainer
                                : AppColors.onSafeContainer,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${_alerts.length} active alert(s) in your neighbourhood radius. Always verify bank SMS or soundbox before handing goods.',
                    style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Large 56dp One-Tap Red Report CTA (Stitch parity)
          FilledButton.icon(
            onPressed: () => context.push('/report'),
            icon: const Icon(Icons.report, size: 22),
            label: Text(
              s.reportSuspiciousPayment,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
            ),
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.highRisk,
              foregroundColor: Colors.white,
              minimumSize: const Size.fromHeight(56),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
          ),
          const SizedBox(height: 12),

          // 2-column KPI Summary Row
          Row(
            children: [
              Expanded(
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          s.nearbyAlerts,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${_alerts.length}',
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.bold,
                            color: AppColors.highRisk,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          s.yourReports,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${_incidents.length}',
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.bold,
                            color: AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),

          // Recent Nearby Alerts Header
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                s.recentNearbyAlerts,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
              ),
              TextButton(
                onPressed: () => context.go('/alerts'),
                child: Text(s.seeAll),
              ),
            ],
          ),
          if (_alerts.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Text(
                  'No active alerts in your neighbourhood right now.',
                  style: TextStyle(color: AppColors.textSecondary),
                ),
              ),
            )
          else
            ..._alerts.take(2).map(
                  (a) => Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: ListTile(
                      onTap: () => context.push('/alerts/${a['id']}'),
                      title: Text(
                        a['title_en']?.toString() ?? 'Alert',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        '${a['zone_code']} · ${(a['radius_meters'] ?? 2000) ~/ 1000} km radius',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                    ),
                  ),
                ),
          const SizedBox(height: 12),

          // Safety Tip Banner (Stitch parity)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.infoContainer,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.info.withValues(alpha: 0.3)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.tips_and_updates_outlined, color: AppColors.onInfoContainer),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    s.safetyTip,
                    style: const TextStyle(fontSize: 13, color: AppColors.onInfoContainer),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
