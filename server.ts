import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const PYTHON_DIR = path.resolve(__dirname, 'python');

const ALLOWED_PYTHON_FILES: Record<string, { title: string; subtitle: string; language: string }> = {
  'anpr_yolo_easyocr.py': {
    title: 'YOLOv8 + OpenCV + EasyOCR Pipeline',
    subtitle: 'Full 4-stage image & video ANPR processor with CLAHE contrast enhancement and CSV logging',
    language: 'python',
  },
  'anpr_tesseract_video.py': {
    title: 'OpenCV Contour + PyTesseract Video Streamer',
    subtitle: 'Lightweight real-time webcam/RTSP plate detector using adaptive thresholding and Tesseract OCR',
    language: 'python',
  },
  'requirements.txt': {
    title: 'Python Dependencies',
    subtitle: 'Ultralytics YOLO, OpenCV, EasyOCR, PyTesseract, and NumPy',
    language: 'text',
  },
  'README.md': {
    title: 'Setup & CLI Usage Guide',
    subtitle: 'Installation steps, Tesseract system binary notes, and CLI commands',
    language: 'markdown',
  },
};

const app = express();
app.use(express.json({ limit: '18mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'platevision-anpr' });
});

app.get('/api/python-files', (_req, res) => {
  try {
    const files = Object.entries(ALLOWED_PYTHON_FILES).map(([filename, meta]) => {
      const fullPath = path.join(PYTHON_DIR, filename);
      const content = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf-8') : '';
      return {
        filename,
        ...meta,
        content,
      };
    });
    res.json({ files });
  } catch (err) {
    console.error('Failed to read python files:', err);
    res.status(500).json({ error: 'Unable to load Python pipeline files.' });
  }
});

app.get('/api/python-files/:filename/download', (req, res) => {
  const { filename } = req.params;
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_PYTHON_FILES, filename)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const fullPath = path.join(PYTHON_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'File missing on disk.' });
    return;
  }
  res.download(fullPath, filename);
});

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  '.git',
  '.aistudio',
  '__pycache__',
  'anpr_outputs',
  'coverage',
]);

function addDirectoryToZip(zip: JSZip, rootDir: string, currentDir: string) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.env' || (entry.name.startsWith('.env.') && entry.name !== '.env.example')) {
      continue;
    }
    if (entry.name === '.DS_Store') continue;

    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      addDirectoryToZip(zip, rootDir, fullPath);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath);
      zip.file(relPath, content);
    }
  }
}

app.get('/api/export-project-zip', async (_req, res) => {
  try {
    const zip = new JSZip();
    addDirectoryToZip(zip, __dirname, __dirname);
    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="platevision-anpr-project.zip"');
    res.send(buffer);
  } catch (err) {
    console.error('Failed to generate project zip:', err);
    res.status(500).json({ error: 'Unable to package project archive.' });
  }
});

app.post('/api/anpr/recognize', async (req, res) => {
  const startedAt = Date.now();

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.',
    });
    return;
  }

  const { imageBase64, mimeType, ocrProfile } = req.body as {
    imageBase64?: string;
    mimeType?: string;
    ocrProfile?: 'easyocr' | 'tesseract';
  };

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    res.status(400).json({ error: 'Missing imageBase64 payload.' });
    return;
  }

  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const resolvedMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
  const profileHint =
    ocrProfile === 'tesseract'
      ? 'Apply strict single-line alphanumeric character segmentation matching Tesseract PSM 7 rules.'
      : 'Apply deep-learning scene text OCR matching EasyOCR multi-script alphanumeric recognition.';

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: resolvedMime,
              data: cleanBase64,
            },
          },
          {
            text:
              'Analyze this vehicle/traffic image as an Automatic Number Plate Recognition (ANPR) system. ' +
              'Locate every visible vehicle and its license/number plate. ' +
              'Return exact normalized bounding boxes on a 0 to 1000 scale (ymin, xmin, ymax, xmax) tightly framing each license plate and each vehicle. ' +
              `${profileHint} ` +
              'Read the exact plate characters carefully, distinguishing O vs 0, I vs 1, B vs 8, S vs 5 using standard license plate syntax. ' +
              'If no license plate is visible in the frame, return an empty detections array and explain why in sceneSummary.',
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sceneSummary: {
              type: Type.STRING,
              description: 'Concise 1-sentence description of the traffic or vehicle scene.',
            },
            detections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  plateText: {
                    type: Type.STRING,
                    description: 'Formatted uppercase license plate string, e.g. MH 12 AB 4821 or 7XJR 904.',
                  },
                  rawOcr: {
                    type: Type.STRING,
                    description: 'Exact raw characters read from the plate without extra spacing.',
                  },
                  confidence: {
                    type: Type.NUMBER,
                    description: 'Confidence score from 0 to 100.',
                  },
                  plateBox: {
                    type: Type.OBJECT,
                    properties: {
                      ymin: { type: Type.INTEGER },
                      xmin: { type: Type.INTEGER },
                      ymax: { type: Type.INTEGER },
                      xmax: { type: Type.INTEGER },
                    },
                    required: ['ymin', 'xmin', 'ymax', 'xmax'],
                  },
                  vehicleBox: {
                    type: Type.OBJECT,
                    properties: {
                      ymin: { type: Type.INTEGER },
                      xmin: { type: Type.INTEGER },
                      ymax: { type: Type.INTEGER },
                      xmax: { type: Type.INTEGER },
                    },
                    required: ['ymin', 'xmin', 'ymax', 'xmax'],
                  },
                  vehicleType: {
                    type: Type.STRING,
                    description: 'Vehicle category such as Sedan, SUV, Delivery Van, Truck, Hatchback, Motorcycle.',
                  },
                  vehicleColor: {
                    type: Type.STRING,
                    description: 'Primary body color of the vehicle.',
                  },
                  plateStyle: {
                    type: Type.STRING,
                    description: 'Plate style such as White Private, Yellow Commercial, Green EV, US State, European.',
                  },
                  regionHint: {
                    type: Type.STRING,
                    description: 'Detected jurisdiction or country format hint, e.g. India · Maharashtra or USA · California.',
                  },
                  notes: {
                    type: Type.STRING,
                    description: 'Short technical note on lighting, perspective skew, or character clarity.',
                  },
                },
                required: [
                  'plateText',
                  'rawOcr',
                  'confidence',
                  'plateBox',
                  'vehicleBox',
                  'vehicleType',
                  'vehicleColor',
                  'plateStyle',
                  'regionHint',
                  'notes',
                ],
              },
            },
          },
          required: ['sceneSummary', 'detections'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as {
      sceneSummary?: string;
      detections?: unknown[];
    };

    const latencyMs = Date.now() - startedAt;
    res.json({
      sceneSummary: parsed.sceneSummary ?? 'Frame processed.',
      detections: Array.isArray(parsed.detections) ? parsed.detections : [],
      latencyMs,
      ocrProfile: ocrProfile ?? 'easyocr',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'ANPR recognition request failed.';
    console.error('ANPR recognition error:', err);
    res.status(502).json({
      error: message,
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PlateVision ANPR server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
