import { AlertCircle, CheckCircle2, ScanText } from 'lucide-react';
import { OcrProfile, ProcessedDetection } from '../types/anpr';
import { PlateCardRender } from './PlateCardRender';

interface InspectionPanelProps {
  detections: ProcessedDetection[];
  selectedDetection: ProcessedDetection | null;
  onSelectDetection: (id: string) => void;
  sceneSummary: string;
  latencyMs: number | null;
  ocrProfile: OcrProfile;
  isProcessing: boolean;
  error: string | null;
  hasRunOnce: boolean;
  onRunRecognition: () => void;
  canRun: boolean;
}

export function InspectionPanel({
  detections,
  selectedDetection,
  onSelectDetection,
  sceneSummary,
  latencyMs,
  ocrProfile,
  isProcessing,
  error,
  hasRunOnce,
  onRunRecognition,
  canRun,
}: InspectionPanelProps) {
  if (isProcessing && !selectedDetection) {
    return (
      <div className="flex h-full flex-col rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">02 – 04. Plate Crop, Preprocessing & OCR</h2>
        <div className="mt-5 space-y-4 animate-pulse">
          <div className="h-20 rounded-md bg-slate-100" />
          <div className="grid grid-cols-3 gap-2">
            <div className="h-14 rounded bg-slate-100" />
            <div className="h-14 rounded bg-slate-100" />
            <div className="h-14 rounded bg-slate-100" />
          </div>
          <div className="h-16 rounded-md bg-slate-100" />
          <div className="h-24 rounded-md bg-slate-100" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col justify-between rounded-lg border border-red-200 bg-white p-5">
        <div>
          <div className="flex items-center gap-2 text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <h2 className="text-sm font-semibold">Recognition Error</h2>
          </div>
          <p className="mt-2 text-sm text-slate-700">{error}</p>
        </div>
        {canRun && (
          <button
            type="button"
            onClick={onRunRecognition}
            className="mt-4 self-start rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Retry Detection
          </button>
        )}
      </div>
    );
  }

  if (!selectedDetection) {
    return (
      <div className="flex h-full flex-col items-start justify-center rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
          <ScanText className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">
          {hasRunOnce ? 'No License Plate Detected' : 'Ready for Plate Extraction'}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          {hasRunOnce
            ? sceneSummary || 'No readable vehicle registration plate was found in this frame. Try another angle or higher resolution capture.'
            : 'Select a sample vehicle or upload an image/video frame, then run recognition to inspect the cropped ROI, OpenCV thresholding stages, and extracted plate number.'}
        </p>
        {canRun && (
          <button
            type="button"
            onClick={onRunRecognition}
            className="mt-5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Run Plate Detection
          </button>
        )}
      </div>
    );
  }

  const conf = Math.round(selectedDetection.confidence);
  const confStatus =
    conf >= 85
      ? { label: 'High Confidence', colorClass: 'text-emerald-700' }
      : conf >= 65
      ? { label: 'Moderate Confidence', colorClass: 'text-amber-700' }
      : { label: 'Manual Check Advised', colorClass: 'text-red-700' };

  const preview = selectedDetection.preview;

  return (
    <div className="flex h-full flex-col rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
        <h2 className="text-sm font-semibold text-slate-900">
          02 – 04. Crop, OpenCV Filters & OCR
        </h2>
        {detections.length > 1 && (
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
            {detections.map((d, idx) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onSelectDetection(d.id)}
                className={`px-2 py-0.5 font-mono text-[11px] font-medium rounded transition-colors cursor-pointer ${
                  d.id === selectedDetection.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                #{idx + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 divide-y divide-slate-200">
        {/* Stage 2: Cropped Plate ROI */}
        <div className="p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700">02. Cropped Plate Region</h3>
            {preview && (
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {preview.widthPx} × {preview.heightPx} px
              </span>
            )}
          </div>

          <div className="mt-2.5 flex min-h-[76px] items-center justify-center rounded-md border border-slate-200 bg-slate-950 p-3">
            {preview ? (
              <img
                src={preview.originalCropUrl}
                alt={`Cropped plate ${selectedDetection.plateText}`}
                referrerPolicy="no-referrer"
                className="max-h-20 w-auto rounded-xs object-contain"
              />
            ) : (
              <span className="text-xs text-slate-400">Crop preview unavailable</span>
            )}
          </div>
        </div>

        {/* Stage 3: OpenCV Preprocessing Pipeline */}
        <div className="p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700">03. OpenCV Preprocessing Stages</h3>
            {preview && (
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Otsu T={preview.otsuThreshold} · Contrast {preview.contrastScore}%
              </span>
            )}
          </div>

          {preview ? (
            <div className="mt-2.5 grid grid-cols-3 gap-2.5">
              <div>
                <div className="flex h-14 items-center justify-center rounded border border-slate-200 bg-slate-950 p-1.5">
                  <img
                    src={preview.grayscaleUrl}
                    alt="Grayscale plate conversion"
                    referrerPolicy="no-referrer"
                    className="max-h-full w-auto object-contain"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 truncate">Grayscale</p>
              </div>
              <div>
                <div className="flex h-14 items-center justify-center rounded border border-slate-200 bg-slate-950 p-1.5">
                  <img
                    src={preview.claheUrl}
                    alt="Contrast stretched plate"
                    referrerPolicy="no-referrer"
                    className="max-h-full w-auto object-contain"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 truncate">CLAHE Contrast</p>
              </div>
              <div>
                <div className="flex h-14 items-center justify-center rounded border border-slate-200 bg-slate-950 p-1.5">
                  <img
                    src={preview.thresholdUrl}
                    alt="Otsu binary thresholded plate"
                    referrerPolicy="no-referrer"
                    className="max-h-full w-auto object-contain"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 truncate">Otsu Binary</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">Preprocessing buffers pending.</p>
          )}
        </div>

        {/* Stage 4: Output Plate Number */}
        <div className="p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700">04. Recognized Plate Output</h3>
            <span className="text-[11px] text-slate-500">
              {ocrProfile === 'tesseract' ? 'Tesseract Profile' : 'EasyOCR Profile'}
              {latencyMs !== null ? ` · ${(latencyMs / 1000).toFixed(2)}s` : ''}
            </span>
          </div>

          <div className="mt-3">
            <PlateCardRender
              plateText={selectedDetection.plateText}
              plateStyle={selectedDetection.plateStyle}
              regionHint={selectedDetection.regionHint}
            />
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <dt className="text-slate-500">Confidence</dt>
              <dd className={`mt-0.5 flex items-center gap-1 font-medium tabular-nums ${confStatus.colorClass}`}>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{conf}% · {confStatus.label}</span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Vehicle</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {selectedDetection.vehicleColor} {selectedDetection.vehicleType}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Region & Style</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {selectedDetection.regionHint} · {selectedDetection.plateStyle}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Raw OCR String</dt>
              <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                {selectedDetection.rawOcr}
              </dd>
            </div>
          </dl>

          {selectedDetection.notes && (
            <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
              {selectedDetection.notes}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
