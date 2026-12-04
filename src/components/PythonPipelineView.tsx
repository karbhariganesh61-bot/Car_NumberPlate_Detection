import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { PythonFileItem } from '../types/anpr';

export function PythonPipelineView() {
  const [files, setFiles] = useState<PythonFileItem[]>([]);
  const [selectedFilename, setSelectedFilename] = useState<string>('anpr_yolo_easyocr.py');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function fetchFiles() {
      try {
        const res = await fetch('/api/python-files');
        if (!res.ok) throw new Error('Failed to load Python pipeline files.');
        const data = (await res.json()) as { files: PythonFileItem[] };
        if (!cancelled) {
          setFiles(data.files);
          if (data.files.length > 0) {
            setSelectedFilename(data.files[0].filename);
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load files.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchFiles();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeFile = files.find((f) => f.filename === selectedFilename) ?? files[0] ?? null;

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Python + OpenCV + YOLO + EasyOCR / Tesseract Pipeline
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Standalone Python scripts matching the 4-stage ANPR procedure for local CLI, batch image, and RTSP/webcam execution.
          </p>
        </div>

        <a
          href="/api/export-project-zip"
          download="platevision-anpr-project.zip"
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download Full Project (.zip)</span>
        </a>
      </div>

      {/* 4-Stage Architecture Overview */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            step: '01. Capture Vehicle Image',
            detail: 'cv2.imread / cv2.VideoCapture reads still images, MP4 clips, or live camera feeds.',
          },
          {
            step: '02. Detect & Crop Plate',
            detail: 'YOLOv8 locates vehicles and plate ROIs, refined by OpenCV Canny edges & 4-point contours.',
          },
          {
            step: '03. Apply Preprocessing & OCR',
            detail: 'Grayscale, bilateral denoise, CLAHE contrast, and Otsu thresholding feed EasyOCR or PyTesseract.',
          },
          {
            step: '04. Output Plate Number',
            detail: 'Regex-normalized plate strings, annotated bounding-box frames, and timestamped CSV logs.',
          },
        ].map((stage) => (
          <div key={stage.step} className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-xs font-semibold text-slate-900">{stage.step}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{stage.detail}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="h-80 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-white p-5 text-sm text-red-700">
          {error}
        </div>
      ) : activeFile ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {files.map((f) => (
                <button
                  key={f.filename}
                  type="button"
                  onClick={() => setSelectedFilename(f.filename)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    f.filename === activeFile.filename
                      ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  <span>{f.filename}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>

              <a
                href={`/api/python-files/${encodeURIComponent(activeFile.filename)}/download`}
                download={activeFile.filename}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download {activeFile.filename}</span>
              </a>
            </div>
          </div>

          <div className="border-b border-slate-200 px-4 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">{activeFile.title}</span>
            <span className="mx-2 text-slate-300">·</span>
            <span>{activeFile.subtitle}</span>
          </div>

          <pre className="max-h-[540px] overflow-auto bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-100">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      ) : null}
    </div>
  );
}
