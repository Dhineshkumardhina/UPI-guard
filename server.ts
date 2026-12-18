import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_BASE64_LENGTH = 7_500_000; // ~5.5 MB binary image

const VALID_SCAM_TECHNIQUES = [
  'Edited UPI Success Screen',
  'Rushed Counter Exit',
  'Fake Soundbox / Audio Spoof',
  'Pending Transaction Claim',
  'QR Sticker Swap Attempt',
  'Collect Request ("Accept to Receive")',
];

const EVIDENCE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    suggestedIncidentType: {
      type: 'string',
      enum: [
        'fake_screenshot',
        'not_received',
        'suspicious_behaviour',
        'fake_confirmation',
        'other_suspicious',
      ],
      description: 'Most appropriate incident category for the uploaded evidence.',
    },
    suggestedTechnique: {
      type: 'string',
      description: 'Closest matching UPI scam technique label.',
    },
    confidenceLevel: {
      type: 'string',
      enum: ['Low', 'Medium', 'High'],
      description: 'Advisory confidence level for human reviewer triage only.',
    },
    tamperingCues: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 concise visual or contextual observations in English.',
    },
    tamperingCuesTa: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 concise visual or contextual observations in Tamil.',
    },
    sensitiveDataDetected: {
      type: 'boolean',
      description: 'True if UPI PIN, OTP, CVV, full card number, or sensitive banking password appears visible.',
    },
    sensitiveDataWarning: {
      type: 'string',
      description: 'Plain English warning if sensitive credentials appear visible, or confirmation none detected.',
    },
    sensitiveDataWarningTa: {
      type: 'string',
      description: 'Tamil warning if sensitive credentials appear visible, or confirmation none detected.',
    },
    summary: {
      type: 'string',
      description: '1-2 sentence advisory summary for the merchant and human reviewer in English.',
    },
    summaryTa: {
      type: 'string',
      description: '1-2 sentence advisory summary for the merchant and human reviewer in Tamil.',
    },
  },
  required: [
    'suggestedIncidentType',
    'suggestedTechnique',
    'confidenceLevel',
    'tamperingCues',
    'tamperingCuesTa',
    'sensitiveDataDetected',
    'sensitiveDataWarning',
    'sensitiveDataWarningTa',
    'summary',
    'summaryTa',
  ],
};

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze-evidence', async (req, res) => {
    try {
      const body = req.body as {
        imageDataUrl?: unknown;
        notes?: unknown;
        amount?: unknown;
      };

      if (typeof body?.imageDataUrl !== 'string') {
        res.status(400).json({ error: 'Please provide an image screenshot to analyze.' });
        return;
      }

      const match = body.imageDataUrl.match(
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/
      );
      if (!match) {
        res.status(400).json({
          error: 'Unsupported file format. Please upload a PNG, JPG, or WEBP screenshot.',
        });
        return;
      }

      const rawMime = match[1];
      const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      const base64Data = match[2];

      if (base64Data.length > MAX_IMAGE_BASE64_LENGTH) {
        res.status(400).json({
          error: 'Image file is too large. Please upload a screenshot under 5 MB.',
        });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'AI receipt analysis is unavailable until GEMINI_API_KEY is configured in Settings > Secrets.',
        });
        return;
      }

      const merchantNotes =
        typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
      const reportedAmount =
        typeof body.amount === 'string' ? body.amount.trim().slice(0, 40) : '';

      const promptParts = [
        'Inspect this uploaded UPI payment screenshot or counter evidence image for a local Indian merchant.',
        reportedAmount ? `Merchant reported amount: ${reportedAmount}.` : '',
        merchantNotes ? `Merchant description: ${merchantNotes}.` : '',
        `Choose suggestedTechnique from: ${VALID_SCAM_TECHNIQUES.join(', ')}.`,
        'Check carefully for: (1) visual tampering cues such as mismatched rupee font/size, cropped status bars, inconsistent timestamps, missing/unusual 12-digit UTR/UPI Ref ID, generic green banner overlays, or pending-vs-completed wording; and (2) whether any sensitive credentials (UPI PIN entry keypad/digits, banking OTP SMS, CVV, full card number, or netbanking password) appear visible in the screenshot.',
        'Keep all findings strictly advisory for human review. Never claim definitive criminal proof or invent accuracy percentages.',
        'Provide concise plain-language responses in both English and Tamil (தமிழ்).',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an advisory UPI fraud triage assistant for Indian small merchants and human safety reviewers. Inspect payment screenshots strictly for visual tampering cues and accidental credential exposure (PIN/OTP). Output clear, factual, non-accusatory JSON matching the requested schema.',
        input: [
          {
            type: 'image',
            mime_type: mimeType as 'image/png' | 'image/jpeg' | 'image/webp',
            data: base64Data,
          },
          {
            type: 'text',
            text: promptParts,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EVIDENCE_RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        res.status(502).json({
          error: 'AI analysis returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawOutput) as {
        suggestedIncidentType: string;
        suggestedTechnique: string;
        confidenceLevel: 'Low' | 'Medium' | 'High';
        tamperingCues: string[];
        tamperingCuesTa: string[];
        sensitiveDataDetected: boolean;
        sensitiveDataWarning: string;
        sensitiveDataWarningTa: string;
        summary: string;
        summaryTa: string;
      };

      const matchedTechnique =
        VALID_SCAM_TECHNIQUES.find(
          (t) => t.toLowerCase() === parsed.suggestedTechnique?.toLowerCase()
        ) ?? VALID_SCAM_TECHNIQUES[0];

      res.json({
        analysis: {
          ...parsed,
          suggestedTechnique: matchedTechnique,
          tamperingCues: Array.isArray(parsed.tamperingCues)
            ? parsed.tamperingCues.slice(0, 4)
            : [],
          tamperingCuesTa: Array.isArray(parsed.tamperingCuesTa)
            ? parsed.tamperingCuesTa.slice(0, 4)
            : [],
          model: 'gemini-4-hydrogen',
          analyzedAt: new Date().toISOString(),
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected error';
      console.error('Evidence analysis error:', message);

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
        res.status(403).json({
          error:
            'Gemini API key was rejected. Please verify GEMINI_API_KEY in the Settings > Secrets panel.',
        });
        return;
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'AI analysis quota limit reached temporarily. Please wait a moment and try again.',
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to analyze screenshot right now. You can still submit your report for manual review.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`UPI Guard 2.0 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
