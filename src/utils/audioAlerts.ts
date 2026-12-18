import { INCIDENT_TYPE_LABELS } from '../i18n';
import { FraudIncident, Language, SirenPattern } from '../types';

let sharedAudioCtx: AudioContext | null = null;
let activeOscillators: OscillatorNode[] = [];
let activeTimers: number[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function stopAudioAlerts(): void {
  activeTimers.forEach((id) => window.clearTimeout(id));
  activeTimers = [];

  activeOscillators.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Oscillator already ended
    }
  });
  activeOscillators = [];

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

export function playAlertSiren(pattern: SirenPattern = 'urgent_siren'): number {
  stopAudioAlerts();
  const ctx = getAudioContext();
  if (!ctx) return 0;

  const now = ctx.currentTime;
  let durationMs = 1500;

  const scheduleTone = (
    startOffsetSec: number,
    durationSec: number,
    freqStart: number,
    freqEnd: number,
    wave: OscillatorType,
    peakGain: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = wave;
    osc.frequency.setValueAtTime(freqStart, now + startOffsetSec);
    if (freqEnd !== freqStart) {
      osc.frequency.linearRampToValueAtTime(
        freqEnd,
        now + startOffsetSec + durationSec
      );
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, now + startOffsetSec);

    gain.gain.setValueAtTime(0.0001, now + startOffsetSec);
    gain.gain.exponentialRampToValueAtTime(
      peakGain,
      now + startOffsetSec + 0.03
    );
    gain.gain.setValueAtTime(
      peakGain,
      now + startOffsetSec + Math.max(0.04, durationSec - 0.04)
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + startOffsetSec + durationSec
    );

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + startOffsetSec);
    osc.stop(now + startOffsetSec + durationSec + 0.02);
    activeOscillators.push(osc);
  };

  if (pattern === 'urgent_siren') {
    // 3 alternating high-priority emergency sweeps (Hi-Lo-Hi)
    scheduleTone(0.0, 0.36, 780, 1280, 'sawtooth', 0.14);
    scheduleTone(0.38, 0.36, 1280, 740, 'sawtooth', 0.14);
    scheduleTone(0.76, 0.38, 780, 1340, 'sawtooth', 0.15);
    scheduleTone(1.16, 0.32, 1340, 880, 'triangle', 0.13);
    durationMs = 1520;
  } else if (pattern === 'counter_chime') {
    // Rapid 3-note ascending soundbox warning chime repeated twice
    const notes = [784, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      scheduleTone(i * 0.14, 0.13, freq, freq, 'triangle', 0.18);
      scheduleTone(0.56 + i * 0.14, 0.13, freq, freq, 'triangle', 0.18);
    });
    scheduleTone(1.02, 0.34, 1568, 1568, 'sine', 0.16);
    durationMs = 1400;
  } else {
    // High-contrast 4-pulse radar beacon for noisy street stalls
    [0.0, 0.28, 0.56, 0.84].forEach((offset) => {
      scheduleTone(offset, 0.18, 1120, 1120, 'square', 0.11);
    });
    durationMs = 1120;
  }

  return durationMs;
}

export function buildAlertSpeechMessage(
  incident: FraudIncident,
  language: Language
): string {
  const cleanAmount = incident.amount.replace(/₹/g, '').trim();
  const typeLabel = INCIDENT_TYPE_LABELS[incident.type][language];

  if (language === 'ta') {
    const amountPhrase =
      cleanAmount && cleanAmount !== 'Not specified'
        ? `${cleanAmount} ரூபாய் `
        : '';
    return `அவசர UPI Guard எச்சரிக்கை! ${incident.zone} பகுதியில், ${incident.distanceLabel} தொலைவில், ${amountPhrase}${typeLabel} புகார் செய்யப்பட்டுள்ளது. பொருளை வழங்கும் முன் உங்கள் வங்கி செயலி அல்லது Soundbox சரிபார்க்கவும்.`;
  }

  const amountPhrase =
    cleanAmount && cleanAmount !== 'Not specified'
      ? ` for ${cleanAmount} rupees`
      : '';
  return `High priority UPI Guard alert! ${typeLabel} reported in ${incident.zone}, ${incident.distanceLabel}${amountPhrase}. Confirm bank credit on your app or soundbox before handing over items.`;
}

export function speakAlertMessage(
  text: string,
  language: Language,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = language === 'ta' ? 'ta-IN' : 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = language === 'ta' ? 0.95 : 1.02;
    utterance.pitch = 1.05;
    utterance.volume = 1;

    const voices = synth.getVoices();
    if (voices.length > 0) {
      const preferred =
        voices.find((v) =>
          v.lang.toLowerCase().startsWith(language === 'ta' ? 'ta' : 'en-in')
        ) ||
        voices.find((v) =>
          v.lang.toLowerCase().startsWith(language === 'ta' ? 'ta' : 'en')
        );
      if (preferred) {
        utterance.voice = preferred;
      }
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    synth.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function triggerSevereAudioAlert(params: {
  incident: FraudIncident;
  language: Language;
  soundboxEnabled: boolean;
  voiceEnabled: boolean;
  sirenPattern: SirenPattern;
  onAudioComplete?: () => void;
}): { speechText: string; playedAudio: boolean } {
  const speechText = buildAlertSpeechMessage(params.incident, params.language);

  if (!params.soundboxEnabled && !params.voiceEnabled) {
    params.onAudioComplete?.();
    return { speechText, playedAudio: false };
  }

  let sirenMs = 0;
  if (params.soundboxEnabled) {
    sirenMs = playAlertSiren(params.sirenPattern);
  } else {
    stopAudioAlerts();
  }

  if (params.voiceEnabled) {
    const timerId = window.setTimeout(
      () => {
        speakAlertMessage(speechText, params.language, params.onAudioComplete);
      },
      sirenMs > 0 ? Math.max(400, sirenMs - 120) : 50
    );
    activeTimers.push(timerId);
  } else if (sirenMs > 0) {
    const timerId = window.setTimeout(() => {
      params.onAudioComplete?.();
    }, sirenMs + 80);
    activeTimers.push(timerId);
  } else {
    params.onAudioComplete?.();
  }

  return { speechText, playedAudio: true };
}
