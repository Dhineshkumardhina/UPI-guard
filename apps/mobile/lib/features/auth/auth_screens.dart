import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';

import 'package:upi_guard_mobile/core/l10n/app_strings.dart';
import 'package:upi_guard_mobile/core/theme/app_theme.dart';
import 'package:upi_guard_mobile/data/merchant_mobile_repository.dart';

/// Screen 4: Merchant Registration
class MerchantRegisterScreen extends ConsumerStatefulWidget {
  const MerchantRegisterScreen({super.key});

  @override
  ConsumerState<MerchantRegisterScreen> createState() => _MerchantRegisterScreenState();
}

class _MerchantRegisterScreenState extends ConsumerState<MerchantRegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _ownerCtrl = TextEditingController();
  final _shopCtrl = TextEditingController();
  final _zoneCtrl = TextEditingController(text: 'T. Nagar');
  final _cityCtrl = TextEditingController(text: 'Chennai');
  final _pinCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  String _category = 'Tea Shop & Snacks';
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _ownerCtrl.dispose();
    _shopCtrl.dispose();
    _zoneCtrl.dispose();
    _cityCtrl.dispose();
    _pinCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final lang = ref.read(languageProvider) == AppLanguage.ta ? 'ta' : 'en';
      await ref.read(mobileRepoProvider).registerAndOnboard(
            fullName: _ownerCtrl.text.trim(),
            shopName: _shopCtrl.text.trim(),
            category: _category,
            locality: _zoneCtrl.text.trim(),
            city: _cityCtrl.text.trim(),
            pinCode: _pinCtrl.text.trim(),
            phone: _phoneCtrl.text.trim(),
            latitude: 13.0418,
            longitude: 80.2341,
            languageCode: lang,
          );
      if (mounted) context.go('/location-setup');
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Register Your Shop')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_error != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 14),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.highRiskContainer,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(_error!, style: const TextStyle(color: AppColors.onHighRiskContainer)),
                ),
              TextFormField(
                controller: _ownerCtrl,
                decoration: const InputDecoration(labelText: 'Owner Full Name'),
                validator: (v) => (v == null || v.trim().length < 2) ? 'Enter owner name' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _shopCtrl,
                decoration: const InputDecoration(labelText: 'Shop / Business Name'),
                validator: (v) => (v == null || v.trim().length < 2) ? 'Enter shop name' : null,
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                value: _category,
                decoration: const InputDecoration(labelText: 'Business Category'),
                items: const [
                  DropdownMenuItem(value: 'Tea Shop & Snacks', child: Text('Tea Shop & Snacks')),
                  DropdownMenuItem(value: 'Grocery & General', child: Text('Grocery & General')),
                  DropdownMenuItem(value: 'Pharmacy', child: Text('Pharmacy')),
                  DropdownMenuItem(value: 'Bakery & Sweets', child: Text('Bakery & Sweets')),
                ],
                onChanged: (v) => setState(() => _category = v ?? _category),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Mobile Number (+91)'),
                validator: (v) {
                  final clean = (v ?? '').replaceAll(RegExp(r'\s+'), '');
                  return RegExp(r'^(\+91)?[6-9][0-9]{9}$').hasMatch(clean)
                      ? null
                      : 'Enter valid 10-digit Indian mobile number';
                },
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _zoneCtrl,
                      decoration: const InputDecoration(labelText: 'Locality / Zone'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextFormField(
                      controller: _pinCtrl,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      decoration: const InputDecoration(labelText: 'PIN Code', counterText: ''),
                      validator: (v) => RegExp(r'^[1-9][0-9]{5}$').hasMatch(v?.trim() ?? '')
                          ? null
                          : '6-digit PIN',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  minimumSize: const Size.fromHeight(50),
                ),
                child: _submitting
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Register & Setup Shop Location'),
              ),
              const SizedBox(height: 12),
              TextButton(
                onPressed: () => context.go('/login'),
                child: const Text('Already registered? Sign in with OTP'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Screen 5: OTP Login
class OtpLoginScreen extends ConsumerStatefulWidget {
  const OtpLoginScreen({super.key});

  @override
  ConsumerState<OtpLoginScreen> createState() => _OtpLoginScreenState();
}

class _OtpLoginScreenState extends ConsumerState<OtpLoginScreen> {
  final _phoneCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  bool _otpSent = false;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
  }

  Future<void> _verifyOtp() async {
    if (!RegExp(r'^[0-9]{6}$').hasMatch(_otpCtrl.text.trim())) {
      setState(() => _error = 'Enter a valid 6-digit OTP.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(mobileRepoProvider).loginWithPhoneOtp(
            phone: _phoneCtrl.text.trim(),
            otpCode: _otpCtrl.text.trim(),
          );
      if (mounted) context.go('/home');
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Merchant OTP Login')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_error != null)
              Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.highRiskContainer,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(_error!, style: const TextStyle(color: AppColors.onHighRiskContainer)),
              ),
            TextField(
              controller: _phoneCtrl,
              keyboardType: TextInputType.phone,
              enabled: !_otpSent,
              decoration: const InputDecoration(
                labelText: 'Registered Mobile Number',
                hintText: '+91 98401 22419',
              ),
            ),
            const SizedBox(height: 14),
            if (_otpSent) ...[
              TextField(
                controller: _otpCtrl,
                keyboardType: TextInputType.number,
                maxLength: 6,
                decoration: const InputDecoration(labelText: '6-Digit OTP'),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _loading ? null : _verifyOtp,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  minimumSize: const Size.fromHeight(50),
                ),
                child: Text(_loading ? 'Verifying...' : 'Verify & Sign In'),
              ),
            ] else
              FilledButton(
                onPressed: () {
                  final clean = _phoneCtrl.text.replaceAll(RegExp(r'\s+'), '');
                  if (!RegExp(r'^(\+91)?[6-9][0-9]{9}$').hasMatch(clean)) {
                    setState(() => _error = 'Enter a valid 10-digit Indian mobile number.');
                    return;
                  }
                  setState(() {
                    _error = null;
                    _otpSent = true;
                  });
                },
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  minimumSize: const Size.fromHeight(50),
                ),
                child: const Text('Send OTP'),
              ),
            const SizedBox(height: 14),
            TextButton(
              onPressed: () => context.go('/register'),
              child: const Text('New merchant? Register your shop'),
            ),
          ],
        ),
      ),
    );
  }
}

/// Screen 6: Shop Location Setup (Handles GPS permission denial & location unavailable states)
class ShopLocationSetupScreen extends ConsumerStatefulWidget {
  const ShopLocationSetupScreen({super.key});

  @override
  ConsumerState<ShopLocationSetupScreen> createState() => _ShopLocationSetupScreenState();
}

class _ShopLocationSetupScreenState extends ConsumerState<ShopLocationSetupScreen> {
  final _zoneCtrl = TextEditingController(text: 'TN-CHN-TNAGAR');
  double? _lat;
  double? _lng;
  String? _statusMessage;
  bool _permissionDenied = false;
  bool _locationUnavailable = false;
  bool _saving = false;

  Future<void> _detectGps() async {
    setState(() {
      _permissionDenied = false;
      _locationUnavailable = false;
      _statusMessage = 'Checking location services...';
    });

    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      setState(() {
        _locationUnavailable = true;
        _statusMessage =
            'Device GPS is turned off. Enable Location Services or enter your approximate zone manually.';
      });
      return;
    }

    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
      setState(() {
        _permissionDenied = true;
        _statusMessage =
            'Location permission denied. You can open Settings to allow GPS or continue using manual zone selection.';
      });
      return;
    }

    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium),
      );
      setState(() {
        _lat = pos.latitude;
        _lng = pos.longitude;
        _statusMessage =
            'Location acquired (generalized to ~500 m privacy zone before sharing).';
      });
    } catch (_) {
      setState(() {
        _locationUnavailable = true;
        _statusMessage = 'Unable to acquire GPS fix. Please use manual zone fallback below.';
      });
    }
  }

  Future<void> _saveLocation() async {
    setState(() => _saving = true);
    try {
      await ref.read(mobileRepoProvider).updateShopLocation(
            latitude: _lat ?? 13.0418,
            longitude: _lng ?? 80.2341,
            zoneCode: _zoneCtrl.text.trim(),
          );
      if (mounted) context.go('/home');
    } catch (e) {
      setState(() => _statusMessage = e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Shop Location Setup')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Set your approximate shop zone so UPI Guard can deliver hyperlocal fraud alerts within 1–5 km.',
              style: TextStyle(fontSize: 14, color: AppColors.textSecondary),
            ),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: _detectGps,
              icon: const Icon(Icons.my_location),
              label: const Text('Detect Shop GPS Location'),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
            ),
            if (_statusMessage != null) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: (_permissionDenied || _locationUnavailable)
                      ? AppColors.warningContainer
                      : AppColors.safeContainer,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_statusMessage!),
                    if (_permissionDenied)
                      TextButton(
                        onPressed: Geolocator.openAppSettings,
                        child: const Text('Open App Permission Settings'),
                      ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 16),
            TextField(
              controller: _zoneCtrl,
              decoration: const InputDecoration(
                labelText: 'Manual Zone Code Fallback',
                hintText: 'TN-CHN-TNAGAR',
              ),
            ),
            const Spacer(),
            FilledButton(
              onPressed: _saving ? null : _saveLocation,
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.primary,
                minimumSize: const Size.fromHeight(50),
              ),
              child: Text(_saving ? 'Saving Zone...' : 'Confirm Shop Zone & Continue'),
            ),
          ],
        ),
      ),
    );
  }
}
