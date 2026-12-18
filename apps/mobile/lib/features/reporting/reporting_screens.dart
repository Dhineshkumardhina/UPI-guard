import 'package:crypto/crypto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/storage/secure_session_storage.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/data/merchant_mobile_repository.dart';

/// Screen 8: Fraud Reporting (Connected to shared POST /api/v1/incidents)
class FraudReportScreen extends ConsumerStatefulWidget {
  const FraudReportScreen({super.key});

  @override
  ConsumerState<FraudReportScreen> createState() => _FraudReportScreenState();
}

class _FraudReportScreenState extends ConsumerState<FraudReportScreen> {
  final _descCtrl = TextEditingController();
  final _amountCtrl = TextEditingController();
  final _utrCtrl = TextEditingController();
  String _categoryCode = 'fake_screenshot';
  bool _submitting = false;
  String? _error;

  static const _categories = [
    ('fake_screenshot', 'Fake UPI Payment Screenshot', 'Edited UPI Success Screen'),
    ('not_received', 'Payment Not Received', 'Rushed Counter Exit'),
    ('suspicious_behaviour', 'Suspicious Payment Behaviour', 'Collect Request Trick'),
    ('fake_confirmation', 'Fake Payment Confirmation', 'Fake Soundbox / Audio Spoof'),
  ];

  @override
  void dispose() {
    _descCtrl.dispose();
    _amountCtrl.dispose();
    _utrCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_descCtrl.text.trim().length < 15) {
      setState(() => _error = 'Please describe what happened (at least 15 characters).');
      return;
    }
    final utr = _utrCtrl.text.trim();
    if (utr.isNotEmpty && !RegExp(r'^[A-Za-z0-9]{12}$').hasMatch(utr)) {
      setState(() => _error = 'If entered, UTR must be exactly 12 alphanumeric characters.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final zone = await ref.read(secureStorageProvider).readZone() ?? 'TN-CHN-TNAGAR';
      final amtNum = double.tryParse(_amountCtrl.text.replaceAll(RegExp(r'[^0-9.]'), ''));
      final matched = _categories.firstWhere((c) => c.$1 == _categoryCode);
      final created = await ref.read(mobileRepoProvider).submitIncident(
            categoryCode: _categoryCode,
            scamTechnique: matched.$3,
            description: _descCtrl.text.trim(),
            latitude: 13.0418,
            longitude: 80.2341,
            zoneCode: zone,
            amountPaise: amtNum != null ? (amtNum * 100).round() : null,
            utrReference: utr.isNotEmpty ? utr : null,
          );
      if (mounted) {
        context.push('/report/${created['id']}/evidence');
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.reportSuspiciousPayment)),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.highRiskContainer,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '${s.safetyBannerTitle}: ${s.safetyBannerBody}',
                style: const TextStyle(color: AppColors.onHighRiskContainer, fontSize: 13),
              ),
            ),
            const SizedBox(height: 14),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(_error!, style: const TextStyle(color: AppColors.highRisk)),
              ),
            ..._categories.map(
              (c) => RadioListTile<String>(
                value: c.$1,
                groupValue: _categoryCode,
                title: Text(c.$2, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                onChanged: (v) => setState(() => _categoryCode = v ?? _categoryCode),
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _amountCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Amount ₹ (Optional)'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _utrCtrl,
                    maxLength: 12,
                    decoration: const InputDecoration(labelText: '12-Digit UTR', counterText: ''),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _descCtrl,
              maxLines: 4,
              decoration: const InputDecoration(
                labelText: 'Describe what happened *',
                hintText: 'Customer showed a cropped green payment screen and left quickly...',
              ),
            ),
            const SizedBox(height: 10),
            Text(
              s.settlementDisclaimer,
              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _submitting ? null : _submit,
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.highRisk,
                minimumSize: const Size.fromHeight(52),
              ),
              child: Text(_submitting ? 'Submitting...' : 'Submit & Attach Evidence'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Screen 9: Evidence Upload (Handles camera/gallery permission denial & signed backend upload)
class EvidenceUploadScreen extends ConsumerStatefulWidget {
  final String incidentId;
  const EvidenceUploadScreen({super.key, required this.incidentId});

  @override
  ConsumerState<EvidenceUploadScreen> createState() => _EvidenceUploadScreenState();
}

class _EvidenceUploadScreenState extends ConsumerState<EvidenceUploadScreen> {
  final _picker = ImagePicker();
  bool _uploading = false;
  bool _permissionDenied = false;
  String? _statusMessage;

  Future<void> _pickAndUpload(ImageSource source) async {
    setState(() {
      _permissionDenied = false;
      _statusMessage = null;
    });

    final perm = source == ImageSource.camera ? Permission.camera : Permission.photos;
    final status = await perm.request();
    if (status.isDenied || status.isPermanentlyDenied) {
      setState(() {
        _permissionDenied = true;
        _statusMessage =
            'Camera/gallery permission denied. Grant permission in OS settings or skip evidence upload.';
      });
      return;
    }

    final file = await _picker.pickImage(source: source, imageQuality: 80, maxWidth: 1600);
    if (file == null) return;

    final bytes = await file.readAsBytes();
    if (bytes.length > 5 * 1024 * 1024) {
      setState(() => _statusMessage = 'Image exceeds 5 MB maximum limit.');
      return;
    }

    setState(() => _uploading = true);
    try {
      final digest = sha256.convert(bytes).toString();
      final headerBytes = bytes.length >= 12 ? bytes.sublist(0, 12) : bytes;
      final headerHex = headerBytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
      final mime = file.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

      await ref.read(mobileRepoProvider).uploadEvidenceMetadata(
            incidentId: widget.incidentId,
            mimeType: mime,
            sizeBytes: bytes.length,
            sha256Hex: digest,
            fileHeaderHex: headerHex,
          );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Evidence screened and linked to incident.')),
        );
        context.go('/history');
      }
    } catch (e) {
      setState(() => _statusMessage = e.toString());
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(stringsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Upload Evidence (Optional)')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.highRiskContainer,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                s.safetyBannerBody,
                style: const TextStyle(color: AppColors.onHighRiskContainer, fontSize: 13),
              ),
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: _uploading ? null : () => _pickAndUpload(ImageSource.camera),
              icon: const Icon(Icons.camera_alt_outlined),
              label: const Text('Capture Screenshot / Photo'),
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.primary,
                minimumSize: const Size.fromHeight(50),
              ),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: _uploading ? null : () => _pickAndUpload(ImageSource.gallery),
              icon: const Icon(Icons.photo_library_outlined),
              label: const Text('Select from Gallery (PNG / JPG ≤ 5 MB)'),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
            ),
            if (_statusMessage != null) ...[
              const SizedBox(height: 16),
              Text(_statusMessage!, style: const TextStyle(color: AppColors.highRisk)),
              if (_permissionDenied)
                TextButton(
                  onPressed: openAppSettings,
                  child: const Text('Open App Permission Settings'),
                ),
            ],
            const Spacer(),
            TextButton(
              onPressed: () => context.go('/history'),
              child: const Text('Skip Evidence & View Incident History'),
            ),
          ],
        ),
      ),
    );
  }
}
