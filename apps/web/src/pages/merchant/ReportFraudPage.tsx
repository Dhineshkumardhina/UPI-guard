import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { merchantRepository } from '@/data/repository';
import type { IncidentCategoryCode } from '@/types/domain';

const INCIDENT_OPTIONS: {
  code: IncidentCategoryCode;
  title: string;
  description: string;
  defaultTechnique: string;
}[] = [
  {
    code: 'fake_screenshot',
    title: 'Fake UPI Payment Screenshot',
    description: 'Customer showed a confirmation screen, but no money arrived.',
    defaultTechnique: 'Edited UPI Success Screen',
  },
  {
    code: 'not_received',
    title: 'Payment Not Received',
    description: 'Customer claimed payment succeeded, but bank shows no credit.',
    defaultTechnique: 'Rushed Counter Exit',
  },
  {
    code: 'suspicious_behaviour',
    title: 'Suspicious Payment Behaviour',
    description: 'Rushed exit, distraction, or collect-request scam attempt.',
    defaultTechnique: 'Collect Request ("Accept to Receive")',
  },
  {
    code: 'fake_confirmation',
    title: 'Fake Payment Confirmation',
    description: 'Fake audio alert or spoofed SMS confirmation shown at counter.',
    defaultTechnique: 'Fake Soundbox / Audio Spoof',
  },
];

const STEPS = [
  'Incident Type',
  'Details',
  'Location',
  'Evidence',
  'Review & Submit',
];

export function ReportFraudPage() {
  const { merchantSession } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [categoryCode, setCategoryCode] = useState<IncidentCategoryCode>('fake_screenshot');
  const [date, setDate] = useState('2026-12-18');
  const [time, setTime] = useState('18:15');
  const [amountInr, setAmountInr] = useState('');
  const [utrReference, setUtrReference] = useState('');
  const [description, setDescription] = useState('');
  const [zone, setZone] = useState(`${merchantSession?.zone ?? 'T. Nagar'} Market Zone`);
  const [evidenceFileName, setEvidenceFileName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const selectedOption =
    INCIDENT_OPTIONS.find((o) => o.code === categoryCode) ?? INCIDENT_OPTIONS[0];

  const handleNext = () => {
    setError(null);
    if (step === 2) {
      if (description.trim().length < 15) {
        setError('Please describe what happened (at least 15 characters).');
        return;
      }
      if (utrReference.trim() && !/^[A-Za-z0-9]{12}$/.test(utrReference.trim())) {
        setError('If provided, UTR / UPI Ref ID must be exactly 12 alphanumeric characters.');
        return;
      }
    }
    if (step === 3 && zone.trim().length < 3) {
      setError('Please confirm your approximate shop zone.');
      return;
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const created = await merchantRepository.submitIncident({
        categoryCode,
        scamTechnique: selectedOption.defaultTechnique,
        date,
        time,
        amountInr,
        utrReference,
        description,
        zone,
        evidenceFileName: evidenceFileName || undefined,
      });
      setSubmittedRef(created.referenceCode);
    } catch {
      setError('Unable to submit report right now. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="max-w-2xl mx-auto bg-surface-card border border-outline-variant rounded-xl p-8 shadow-sm flex flex-col items-center text-center gap-4">
        <div className="w-12 h-12 rounded-full bg-safe-container text-on-safe-container flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-on-surface">Report Submitted for Review</h1>
        <p className="text-sm text-text-secondary">
          Reference ID:{' '}
          <span className="font-mono font-semibold text-on-surface">{submittedRef}</span>. Your
          report has entered the Under Review queue (dev fixture session).
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/merchant/history')}
            className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-on-primary-container"
          >
            View Incident History
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmittedRef(null);
              setStep(1);
              setDescription('');
              setAmountInr('');
              setUtrReference('');
              setEvidenceFileName('');
            }}
            className="px-5 py-2.5 rounded-lg border border-outline-variant bg-surface-card text-sm font-semibold text-on-surface hover:bg-surface-secondary"
          >
            Submit Another Report
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl w-full mx-auto flex flex-col gap-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-on-surface">
          Report Suspicious Activity
        </h1>
        <p className="text-sm text-text-secondary">
          Help alert nearby shops. Submitting a report starts a review—it does not automatically
          verify criminal activity.
        </p>
      </div>

      {/* 5-Step Progress Indicator (Stitch parity) */}
      <nav
        aria-label="Report progress"
        className="bg-surface-card border border-outline-variant rounded-xl p-4 shadow-sm"
      >
        <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const completed = num < step;
            return (
              <li
                key={label}
                className={`flex items-center gap-2 text-xs font-semibold ${
                  active
                    ? 'text-primary'
                    : completed
                      ? 'text-safe'
                      : 'text-text-secondary'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0 ${
                    active
                      ? 'bg-primary text-on-primary'
                      : completed
                        ? 'bg-safe-container text-on-safe-container'
                        : 'bg-surface-secondary text-on-surface-secondary'
                  }`}
                >
                  {num}
                </span>
                <span className="truncate">{label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Security Warning Banner */}
      <div
        role="alert"
        className="bg-high-risk-container border border-high-risk/30 rounded-xl p-4 flex items-start gap-3"
      >
        <ShieldAlert className="w-5 h-5 text-on-high-risk-container shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-on-high-risk-container">Safety Reminder</p>
          <p className="text-sm text-on-high-risk-container">
            Never upload UPI PINs, OTPs, passwords, or complete banking credentials.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-warning-container text-on-warning-container text-sm font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Step Content Card */}
      <section className="bg-surface-card border border-outline-variant rounded-xl p-6 shadow-sm flex flex-col gap-5">
        {step === 1 ? (
          <>
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Step 1: What happened?</h2>
              <p className="text-sm text-text-secondary">
                Choose the option that best matches the incident.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {INCIDENT_OPTIONS.map((opt) => {
                const selected = categoryCode === opt.code;
                return (
                  <label
                    key={opt.code}
                    className={`rounded-xl p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                      selected
                        ? 'border-2 border-primary bg-primary-container/30'
                        : 'border border-outline-variant hover:border-primary'
                    }`}
                  >
                    <input
                      type="radio"
                      name="incident_type"
                      value={opt.code}
                      checked={selected}
                      onChange={() => setCategoryCode(opt.code)}
                      className="mt-1 text-primary focus:ring-primary shrink-0"
                    />
                    <div>
                      <p className="text-sm font-semibold text-on-surface">{opt.title}</p>
                      <p className="text-sm text-text-secondary mt-0.5">{opt.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Step 2: Incident Details</h2>
              <p className="text-sm text-text-secondary">
                Provide factual counter details. UTR is hashed and masked automatically.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Incident Date</span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Approximate Time</span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Amount (₹ Optional)</span>
                <input
                  type="text"
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  placeholder="e.g., 240"
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">12-Digit UTR (Optional)</span>
                <input
                  type="text"
                  maxLength={12}
                  value={utrReference}
                  onChange={(e) => setUtrReference(e.target.value)}
                  placeholder="435219876543"
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-outline bg-surface-card text-sm font-mono text-on-surface"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-surface">Incident Description *</span>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what happened at the counter..."
                className="px-3.5 py-2.5 rounded-lg border border-outline bg-surface-card text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Step 3: Approximate Location</h2>
              <p className="text-sm text-text-secondary">
                Only a ~500 m generalized zone is shared with nearby merchants. Your exact shop
                address stays private.
              </p>
            </div>
            <label className="flex flex-col gap-1.5 max-w-md">
              <span className="text-xs font-semibold text-on-surface">Shop Neighbourhood Zone</span>
              <div className="relative">
                <MapPin className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg border border-outline bg-surface-card text-sm text-on-surface"
                />
              </div>
            </label>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Step 4: Evidence Upload (Optional)</h2>
              <p className="text-sm text-text-secondary">
                PNG, JPG, or WEBP up to 5 MB. Evidence is screened for accidental PIN/OTP exposure.
              </p>
            </div>
            <label className="border-2 border-dashed border-outline rounded-xl p-8 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-primary bg-surface">
              <Upload className="w-7 h-7 text-primary" aria-hidden="true" />
              <span className="text-sm font-semibold text-on-surface">
                {evidenceFileName || 'Click to select payment screenshot (metadata only in dev)'}
              </span>
              <span className="text-xs text-text-secondary">
                Production uploads use 5-minute signed Supabase Storage PUT URLs
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (file.size > 5 * 1024 * 1024) {
                      setError('File exceeds 5 MB limit.');
                      return;
                    }
                    setError(null);
                    setEvidenceFileName(file.name);
                  }
                }}
              />
            </label>
          </>
        ) : null}

        {step === 5 ? (
          <>
            <div>
              <h2 className="text-lg font-semibold text-on-surface">Step 5: Review &amp; Submit</h2>
              <p className="text-sm text-text-secondary">
                Confirm details before submitting to the verification review queue.
              </p>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface rounded-xl p-4 border border-outline-variant text-sm">
              <div>
                <dt className="text-xs font-semibold text-text-secondary">Incident Type</dt>
                <dd className="font-semibold text-on-surface mt-0.5">{selectedOption.title}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-text-secondary">Date &amp; Time</dt>
                <dd className="font-mono text-on-surface mt-0.5">
                  {date} · {time}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-text-secondary">Approximate Zone</dt>
                <dd className="text-on-surface mt-0.5">{zone}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-text-secondary">Amount / Evidence</dt>
                <dd className="text-on-surface mt-0.5">
                  {amountInr ? `₹${amountInr}` : 'Not specified'} ·{' '}
                  {evidenceFileName || 'No screenshot'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-text-secondary">Description</dt>
                <dd className="text-on-surface mt-0.5">{description}</dd>
              </div>
            </dl>
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-outline-variant">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2.5 min-h-[44px] rounded-lg border border-outline-variant bg-surface-card text-sm font-semibold text-on-surface hover:bg-surface-secondary disabled:opacity-40"
          >
            Previous
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-2.5 min-h-[44px] rounded-lg bg-primary text-on-primary text-sm font-semibold shadow-sm hover:bg-on-primary-container"
            >
              Continue to {STEPS[step]}
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-6 py-2.5 min-h-[44px] rounded-lg bg-high-risk text-on-high-risk text-sm font-semibold shadow-sm hover:bg-on-high-risk-container disabled:opacity-50"
            >
              {submitting ? 'Submitting Report...' : 'Submit Incident Report'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
