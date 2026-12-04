import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Code2,
  Database,
  Download,
  Image as ImageIcon,
  Menu,
  Scan,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import { InspectionPanel } from './components/InspectionPanel';
import { OpticalStage } from './components/OpticalStage';
import { PlateLedgerView } from './components/PlateLedgerView';
import { PythonPipelineView } from './components/PythonPipelineView';
import { SAMPLE_VEHICLES } from './data/samples';
import {
  LedgerEntry,
  OcrProfile,
  PlateDetection,
  ProcessedDetection,
  SampleVehicle,
  SourceMode,
  WorkspaceView,
} from './types/anpr';
import { captureVideoFrame, generatePlatePreviews, loadImageAsDataUrl } from './utils/cvProcessing';

interface RecognizeApiResponse {
  sceneSummary: string;
  detections: PlateDetection[];
  latencyMs: number;
  ocrProfile: OcrProfile;
  error?: string;
}

export default function App() {
  const [view, setView] = useState<WorkspaceView>('workstation');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sourceMode, setSourceMode] = useState<SourceMode>('samples');
  const [ocrProfile, setOcrProfile] = useState<OcrProfile>('easyocr');
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_VEHICLES[0].id);

  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(SAMPLE_VEHICLES[0].imageUrl);
  const [activeSourceLabel, setActiveSourceLabel] = useState<string>(SAMPLE_VEHICLES[0].title);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const [detections, setDetections] = useState<ProcessedDetection[]>([]);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [sceneSummary, setSceneSummary] = useState<string>('');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasRunOnce, setHasRunOnce] = useState<boolean>(false);

  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  const [webcamActive, setWebcamActive] = useState<boolean>(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [autoScanActive, setAutoScanActive] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const processingRef = useRef<boolean>(false);
  const initialBootRef = useRef<boolean>(false);

  const stopWebcam = useCallback(() => {
    setAutoScanActive(false);
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((track) => track.stop());
      webcamStreamRef.current = null;
    }
    if (webcamRef.current) {
      webcamRef.current.srcObject = null;
    }
    setWebcamActive(false);
  }, []);

  const startWebcam = useCallback(async () => {
    setWebcamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Camera capture is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      webcamStreamRef.current = stream;
      if (webcamRef.current) {
        webcamRef.current.srcObject = stream;
      }
      setWebcamActive(true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission was denied. Allow camera access and try again.';
      setWebcamError(msg);
      setWebcamActive(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const runRecognitionOnDataUrl = useCallback(
    async (dataUrl: string, mode: SourceMode, label: string, profile: OcrProfile) => {
      if (processingRef.current) return;
      processingRef.current = true;
      setIsProcessing(true);
      setError(null);

      try {
        const res = await fetch('/api/anpr/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: 'image/jpeg',
            ocrProfile: profile,
          }),
        });

        const payload = (await res.json()) as RecognizeApiResponse;
        if (!res.ok) {
          throw new Error(payload.error || `Server returned ${res.status}`);
        }

        const rawDetections = Array.isArray(payload.detections) ? payload.detections : [];

        // Run real HTML5 Canvas cropping and OpenCV-equivalent preprocessing for each plate
        const processed: ProcessedDetection[] = await Promise.all(
          rawDetections.map(async (det, index) => {
            let preview = null;
            try {
              preview = await generatePlatePreviews(dataUrl, det.plateBox);
            } catch {
              preview = null;
            }
            return {
              ...det,
              id: `${Date.now()}-${index}`,
              preview,
            };
          })
        );

        setDetections(processed);
        setSelectedDetectionId(processed[0]?.id ?? null);
        setSceneSummary(payload.sceneSummary || '');
        setLatencyMs(payload.latencyMs ?? null);
        setHasRunOnce(true);

        if (processed.length > 0) {
          const nowIso = new Date().toISOString();
          setLedger((prev) => {
            const next = [...prev];
            for (const item of processed) {
              const duplicateRecent =
                mode === 'video' || mode === 'webcam'
                  ? next.some((e) => e.plateText === item.plateText && e.sourceLabel === label)
                  : false;
              if (!duplicateRecent) {
                next.unshift({
                  id: `${item.id}-${Math.random().toString(36).slice(2, 6)}`,
                  plateText: item.plateText,
                  rawOcr: item.rawOcr,
                  confidence: item.confidence,
                  vehicleType: item.vehicleType,
                  vehicleColor: item.vehicleColor,
                  plateStyle: item.plateStyle,
                  regionHint: item.regionHint,
                  sourceMode: mode,
                  sourceLabel: label,
                  ocrProfile: profile,
                  timestamp: nowIso,
                  latencyMs: payload.latencyMs ?? 0,
                  cropThumbnailUrl: item.preview?.originalCropUrl ?? '',
                });
              }
            }
            return next.slice(0, 100);
          });
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to complete plate recognition.');
        setHasRunOnce(true);
      } finally {
        processingRef.current = false;
        setIsProcessing(false);
      }
    },
    []
  );

  const handleRunCurrentImage = useCallback(async () => {
    if (!activeImageUrl) return;
    try {
      const { dataUrl } = await loadImageAsDataUrl(activeImageUrl);
      await runRecognitionOnDataUrl(dataUrl, sourceMode, activeSourceLabel, ocrProfile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to prepare image for recognition.');
    }
  }, [activeImageUrl, activeSourceLabel, ocrProfile, runRecognitionOnDataUrl, sourceMode]);

  const handleSelectSample = useCallback(
    async (sample: SampleVehicle) => {
      stopWebcam();
      setAutoScanActive(false);
      setSourceMode('samples');
      setSelectedSampleId(sample.id);
      setActiveImageUrl(sample.imageUrl);
      setActiveSourceLabel(sample.title);
      setDetections([]);
      setSelectedDetectionId(null);
      setError(null);
      try {
        const { dataUrl } = await loadImageAsDataUrl(sample.imageUrl);
        await runRecognitionOnDataUrl(dataUrl, 'samples', sample.title, ocrProfile);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to load sample image.');
      }
    },
    [ocrProfile, runRecognitionOnDataUrl, stopWebcam]
  );

  // Initial boot demonstration on first sample
  useEffect(() => {
    if (initialBootRef.current) return;
    initialBootRef.current = true;
    const first = SAMPLE_VEHICLES[0];
    loadImageAsDataUrl(first.imageUrl)
      .then(({ dataUrl }) => runRecognitionOnDataUrl(dataUrl, 'samples', first.title, 'easyocr'))
      .catch(() => {
        // User can trigger manually if initial load is interrupted
      });
  }, [runRecognitionOnDataUrl]);

  const handleImageFileSelected = useCallback(
    (file: File) => {
      stopWebcam();
      setAutoScanActive(false);
      setSourceMode('image');
      setDetections([]);
      setSelectedDetectionId(null);
      setError(null);

      const reader = new FileReader();
      reader.onload = async () => {
        const resultUrl = typeof reader.result === 'string' ? reader.result : null;
        if (!resultUrl) return;
        setActiveImageUrl(resultUrl);
        setActiveSourceLabel(file.name);
        try {
          const { dataUrl } = await loadImageAsDataUrl(resultUrl);
          await runRecognitionOnDataUrl(dataUrl, 'image', file.name, ocrProfile);
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : 'Failed to analyze uploaded image.');
        }
      };
      reader.readAsDataURL(file);
    },
    [ocrProfile, runRecognitionOnDataUrl, stopWebcam]
  );

  const handleVideoFileSelected = useCallback(
    (file: File) => {
      stopWebcam();
      setAutoScanActive(false);
      setSourceMode('video');
      setDetections([]);
      setSelectedDetectionId(null);
      setActiveImageUrl(null);
      setError(null);

      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
      const nextUrl = URL.createObjectURL(file);
      setVideoUrl(nextUrl);
      setActiveSourceLabel(file.name);
    },
    [stopWebcam, videoUrl]
  );

  const handleCaptureVideoFrame = useCallback(
    async (videoEl: HTMLVideoElement) => {
      try {
        const { dataUrl } = captureVideoFrame(videoEl);
        setActiveImageUrl(dataUrl);
        const label =
          sourceMode === 'webcam'
            ? 'Live Webcam'
            : `${activeSourceLabel} @ ${videoEl.currentTime.toFixed(1)}s`;
        await runRecognitionOnDataUrl(dataUrl, sourceMode, label, ocrProfile);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to capture video frame.');
      }
    },
    [activeSourceLabel, ocrProfile, runRecognitionOnDataUrl, sourceMode]
  );

  // Auto-scan interval for video & webcam streams
  useEffect(() => {
    if (!autoScanActive) return;
    const interval = window.setInterval(() => {
      if (processingRef.current) return;
      const el = sourceMode === 'video' ? videoRef.current : sourceMode === 'webcam' ? webcamRef.current : null;
      if (!el || el.readyState < 2) return;
      if (sourceMode === 'video' && el.paused) return;
      handleCaptureVideoFrame(el);
    }, 2500);

    return () => window.clearInterval(interval);
  }, [autoScanActive, handleCaptureVideoFrame, sourceMode]);

  const handleSwitchSourceMode = (mode: SourceMode) => {
    setSourceMode(mode);
    setAutoScanActive(false);
    setError(null);

    if (mode !== 'webcam') {
      stopWebcam();
    }

    if (mode === 'samples') {
      const target = SAMPLE_VEHICLES.find((s) => s.id === selectedSampleId) ?? SAMPLE_VEHICLES[0];
      setActiveImageUrl(target.imageUrl);
      setActiveSourceLabel(target.title);
    } else if (mode === 'image') {
      if (activeImageUrl?.startsWith('/src/assets/')) {
        setActiveImageUrl(null);
        setDetections([]);
        setSelectedDetectionId(null);
        setHasRunOnce(false);
      }
    } else if (mode === 'video') {
      setActiveImageUrl(null);
      setDetections([]);
      setSelectedDetectionId(null);
      setHasRunOnce(false);
    } else if (mode === 'webcam') {
      setActiveImageUrl(null);
      setDetections([]);
      setSelectedDetectionId(null);
      setHasRunOnce(false);
    }
  };

  const selectedDetection =
    detections.find((d) => d.id === selectedDetectionId) ?? detections[0] ?? null;

  const viewTitleMap: Record<WorkspaceView, string> = {
    workstation: 'Live Recognition',
    ledger: 'Plate Ledger',
    python: 'Python Pipeline',
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center border-b border-slate-200 px-5">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PlateVision
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => setView('workstation')}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              view === 'workstation'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Scan className="h-4 w-4 text-blue-600" />
              <span>Live Recognition</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setView('ledger')}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              view === 'ledger'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Database className="h-4 w-4 text-slate-500" />
              <span>Plate Ledger</span>
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">{ledger.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setView('python')}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              view === 'python'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Code2 className="h-4 w-4 text-slate-500" />
              <span>Python Pipeline</span>
            </span>
          </button>

          {/* OCR Engine Profile Control */}
          <div className="pt-5">
            <div className="px-3 pb-2 text-xs font-semibold text-slate-500">
              OCR Engine Profile
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setOcrProfile('easyocr')}
                className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  ocrProfile === 'easyocr'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EasyOCR
              </button>
              <button
                type="button"
                onClick={() => setOcrProfile('tesseract')}
                className={`rounded px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  ocrProfile === 'tesseract'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tesseract
              </button>
            </div>
          </div>
        </nav>

        {/* 4-Stage Reference Summary & Project Export */}
        <div className="border-t border-slate-200 p-4 text-xs text-slate-600 space-y-3">
          <div>
            <p className="font-semibold text-slate-900">ANPR Procedure</p>
            <ol className="mt-2 space-y-1 text-slate-500">
              <li>1. Capture vehicle image</li>
              <li>2. Detect & crop plate ROI</li>
              <li>3. Apply OpenCV filters & OCR</li>
              <li>4. Output plate number</li>
            </ol>
          </div>
          <a
            href="/api/export-project-zip"
            download="platevision-anpr-project.zip"
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-600" />
            <span>Download Project (.zip)</span>
          </a>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-50 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-base font-bold text-slate-900">PlateVision</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1 p-3">
              {(
                [
                  { id: 'workstation', label: 'Live Recognition' },
                  { id: 'ledger', label: `Plate Ledger (${ledger.length})` },
                  { id: 'python', label: 'Python Pipeline' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`block w-full rounded-md px-3 py-2 text-left text-sm font-medium ${
                    view === item.id ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="flex h-14 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap">Workstation</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 whitespace-nowrap">
                {viewTitleMap[view]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {view === 'workstation' ? (
              <button
                type="button"
                disabled={isProcessing || !activeImageUrl}
                onClick={handleRunCurrentImage}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Scan className="h-3.5 w-3.5" />
                <span>{isProcessing ? 'Recognizing...' : 'Run Plate Detection'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('workstation')}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Scan className="h-3.5 w-3.5" />
                <span>Open Workstation</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 sm:p-6">
          {view === 'workstation' && (
            <div className="space-y-5">
              {/* Source Mode Selector Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-slate-900">
                    Number Plate Recognition System
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Capture vehicle imagery, localize plate coordinates, inspect OpenCV filters, and extract plate text.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  {(
                    [
                      { id: 'samples', label: 'Sample Fleet', icon: SlidersHorizontal },
                      { id: 'image', label: 'Upload Image', icon: ImageIcon },
                      { id: 'video', label: 'Video File', icon: Video },
                      { id: 'webcam', label: 'Live Webcam', icon: Camera },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = sourceMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => handleSwitchSourceMode(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sample Fleet Quick Strip */}
              {sourceMode === 'samples' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {SAMPLE_VEHICLES.map((sample) => {
                    const isSelected = sample.id === selectedSampleId;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => handleSelectSample(sample)}
                        className={`group flex items-center gap-3 rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/40'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={sample.imageUrl}
                          alt={sample.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-24 shrink-0 rounded border border-slate-200 object-cover bg-slate-900"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {sample.title}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {sample.context}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-400">
                            {sample.expectedFormat}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Main 2-Column Inspection Split */}
              <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <OpticalStage
                    sourceMode={sourceMode}
                    activeImageUrl={activeImageUrl}
                    videoUrl={videoUrl}
                    detections={detections}
                    selectedDetectionId={selectedDetection?.id ?? null}
                    onSelectDetection={setSelectedDetectionId}
                    isProcessing={isProcessing}
                    onImageFileSelected={handleImageFileSelected}
                    onVideoFileSelected={handleVideoFileSelected}
                    onCaptureVideoFrame={handleCaptureVideoFrame}
                    autoScanActive={autoScanActive}
                    onToggleAutoScan={() => setAutoScanActive((v) => !v)}
                    webcamActive={webcamActive}
                    webcamError={webcamError}
                    onStartWebcam={startWebcam}
                    onStopWebcam={stopWebcam}
                    videoRef={videoRef}
                    webcamRef={webcamRef}
                  />
                </div>

                <div className="lg:col-span-5">
                  <InspectionPanel
                    detections={detections}
                    selectedDetection={selectedDetection}
                    onSelectDetection={setSelectedDetectionId}
                    sceneSummary={sceneSummary}
                    latencyMs={latencyMs}
                    ocrProfile={ocrProfile}
                    isProcessing={isProcessing}
                    error={error}
                    hasRunOnce={hasRunOnce}
                    onRunRecognition={handleRunCurrentImage}
                    canRun={Boolean(activeImageUrl)}
                  />
                </div>
              </div>

              {/* Recent Session Detections Compact Strip */}
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recent Session Detections
                    </h2>
                    <p className="text-xs text-slate-500">
                      Extracted plates logged automatically from images, video frames, and camera captures.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('ledger')}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Full Ledger
                  </button>
                </div>

                {ledger.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-500">
                    Waiting for first plate extraction in this session.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50 text-slate-500">
                          <th className="px-4 py-2 font-medium">Crop</th>
                          <th className="px-4 py-2 font-medium">Plate Number</th>
                          <th className="px-4 py-2 font-medium">Vehicle</th>
                          <th className="px-4 py-2 font-medium">Source</th>
                          <th className="px-4 py-2 font-medium text-right">Confidence</th>
                          <th className="px-4 py-2 font-medium text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ledger.slice(0, 5).map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="px-4 py-2">
                              {entry.cropThumbnailUrl ? (
                                <img
                                  src={entry.cropThumbnailUrl}
                                  alt={`Plate ${entry.plateText}`}
                                  referrerPolicy="no-referrer"
                                  className="h-6 w-16 rounded-xs border border-slate-200 bg-slate-950 object-contain"
                                />
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-4 py-2 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {entry.plateText}
                            </td>
                            <td className="px-4 py-2 text-slate-700 whitespace-nowrap">
                              {entry.vehicleColor} {entry.vehicleType}
                            </td>
                            <td className="px-4 py-2 text-slate-600 whitespace-nowrap">
                              {entry.sourceLabel}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                              {Math.round(entry.confidence)}%
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                              {new Date(entry.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {view === 'ledger' && (
            <PlateLedgerView
              entries={ledger}
              onDeleteEntry={(id) => setLedger((prev) => prev.filter((item) => item.id !== id))}
              onClearAll={() => setLedger([])}
              onNavigateWorkstation={() => setView('workstation')}
            />
          )}

          {view === 'python' && <PythonPipelineView />}
        </main>
      </div>
    </div>
  );
}
