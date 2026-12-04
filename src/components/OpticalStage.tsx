import React, { useEffect, useRef, useState } from 'react';
import { Camera, Pause, Play, RefreshCw, Scan, Upload, Video } from 'lucide-react';
import { ProcessedDetection, SourceMode } from '../types/anpr';

interface OpticalStageProps {
  sourceMode: SourceMode;
  activeImageUrl: string | null;
  videoUrl: string | null;
  detections: ProcessedDetection[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string) => void;
  isProcessing: boolean;
  onImageFileSelected: (file: File) => void;
  onVideoFileSelected: (file: File) => void;
  onCaptureVideoFrame: (videoEl: HTMLVideoElement) => void;
  autoScanActive: boolean;
  onToggleAutoScan: () => void;
  webcamActive: boolean;
  webcamError: string | null;
  onStartWebcam: () => void;
  onStopWebcam: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  webcamRef: React.RefObject<HTMLVideoElement | null>;
}

export function OpticalStage({
  sourceMode,
  activeImageUrl,
  videoUrl,
  detections,
  selectedDetectionId,
  onSelectDetection,
  isProcessing,
  onImageFileSelected,
  onVideoFileSelected,
  onCaptureVideoFrame,
  autoScanActive,
  onToggleAutoScan,
  webcamActive,
  webcamError,
  onStartWebcam,
  onStopWebcam,
  videoRef,
  webcamRef,
}: OpticalStageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [showCapturedOverlay, setShowCapturedOverlay] = useState(true);

  useEffect(() => {
    setShowCapturedOverlay(true);
  }, [activeImageUrl, detections]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('video/')) {
      onVideoFileSelected(file);
    } else if (file.type.startsWith('image/')) {
      onImageFileSelected(file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (sourceMode === 'video' || file.type.startsWith('video/')) {
      onVideoFileSelected(file);
    } else {
      onImageFileSelected(file);
    }
    e.target.value = '';
  };

  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play();
      setIsVideoPlaying(true);
    } else {
      v.pause();
      setIsVideoPlaying(false);
    }
  };

  const isStreamView =
    (sourceMode === 'video' && Boolean(videoUrl) && !showCapturedOverlay) ||
    (sourceMode === 'webcam' && webcamActive && !showCapturedOverlay);

  return (
    <div className="flex flex-col rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            01. Optical Capture & Plate Localization
          </h2>
          <p className="text-xs text-slate-500">
            {sourceMode === 'webcam'
              ? 'Live camera stream · Capture a frame to detect and crop plates'
              : sourceMode === 'video'
              ? 'Video frame extractor · Scrub or auto-scan frames for plates'
              : 'Bounding boxes highlight detected vehicles and localized plate regions'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(sourceMode === 'video' && videoUrl) || (sourceMode === 'webcam' && webcamActive) ? (
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setShowCapturedOverlay(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !showCapturedOverlay ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Stream
              </button>
              <button
                type="button"
                onClick={() => setShowCapturedOverlay(true)}
                disabled={!activeImageUrl}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                  showCapturedOverlay ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Captured Frame
              </button>
            </div>
          ) : null}

          {(sourceMode === 'image' || sourceMode === 'video') && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{sourceMode === 'video' ? 'Choose Video' : 'Choose Image'}</span>
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={sourceMode === 'video' ? 'video/*' : 'image/*,video/*'}
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Calibrated dark optical stage */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative flex min-h-[360px] lg:min-h-[450px] items-center justify-center bg-slate-950 p-4 transition-colors ${
          isDragging ? 'ring-2 ring-inset ring-blue-500 bg-slate-900' : ''
        }`}
      >
        {/* Video element (kept mounted when videoUrl exists so auto-scan can capture frames anytime) */}
        {sourceMode === 'video' && videoUrl && (
          <video
            ref={videoRef}
            src={videoUrl}
            onPlay={() => setIsVideoPlaying(true)}
            onPause={() => setIsVideoPlaying(false)}
            onEnded={() => setIsVideoPlaying(false)}
            controls={!showCapturedOverlay}
            playsInline
            muted
            className={`max-h-[440px] w-auto max-w-full rounded ${
              showCapturedOverlay && activeImageUrl ? 'hidden' : 'block'
            }`}
          />
        )}

        {/* Webcam video element */}
        {sourceMode === 'webcam' && (
          <video
            ref={webcamRef}
            autoPlay
            playsInline
            muted
            className={`max-h-[440px] w-auto max-w-full rounded ${
              !webcamActive || (showCapturedOverlay && activeImageUrl) ? 'hidden' : 'block'
            }`}
          />
        )}

        {/* Captured / Active Image with synchronized 0..1000 SVG Bounding Box Overlay */}
        {activeImageUrl && (!isStreamView) && (
          <div className="relative inline-block max-w-full">
            <img
              src={activeImageUrl}
              alt="Captured vehicle frame for license plate recognition"
              referrerPolicy="no-referrer"
              className="block max-h-[440px] w-auto max-w-full rounded select-none"
            />
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {detections.map((det) => {
                const isSelected = det.id === selectedDetectionId;
                const vx = det.vehicleBox.xmin;
                const vy = det.vehicleBox.ymin;
                const vw = Math.max(10, det.vehicleBox.xmax - det.vehicleBox.xmin);
                const vh = Math.max(10, det.vehicleBox.ymax - det.vehicleBox.ymin);

                const px = det.plateBox.xmin;
                const py = det.plateBox.ymin;
                const pw = Math.max(10, det.plateBox.xmax - det.plateBox.xmin);
                const ph = Math.max(8, det.plateBox.ymax - det.plateBox.ymin);

                return (
                  <g
                    key={det.id}
                    className="pointer-events-auto cursor-pointer"
                    onClick={() => onSelectDetection(det.id)}
                  >
                    {/* Vehicle bounding box */}
                    <rect
                      x={vx}
                      y={vy}
                      width={vw}
                      height={vh}
                      fill="none"
                      stroke={isSelected ? 'rgba(148, 163, 184, 0.85)' : 'rgba(148, 163, 184, 0.45)'}
                      strokeWidth={isSelected ? '2.5' : '1.5'}
                      strokeDasharray="10 6"
                    />
                    {/* License plate bounding box */}
                    <rect
                      x={px}
                      y={py}
                      width={pw}
                      height={ph}
                      fill={isSelected ? 'rgba(37, 99, 235, 0.16)' : 'rgba(37, 99, 235, 0.08)'}
                      stroke={isSelected ? '#3B82F6' : '#60A5FA'}
                      strokeWidth={isSelected ? '4' : '2.5'}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Crisp HTML label tags positioned above plate bounding boxes */}
            {detections.map((det) => {
              const isSelected = det.id === selectedDetectionId;
              const leftPct = Math.min(82, Math.max(0, det.plateBox.xmin / 10));
              const topPct = Math.max(0, det.plateBox.ymin / 10);
              return (
                <button
                  key={`lbl-${det.id}`}
                  type="button"
                  onClick={() => onSelectDetection(det.id)}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className={`absolute -translate-y-full -mt-1 rounded px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider tabular-nums shadow-sm transition-transform cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white ring-1 ring-white/40'
                      : 'bg-slate-900/90 text-slate-100 hover:bg-blue-600'
                  }`}
                >
                  {det.plateText}
                </button>
              );
            })}
          </div>
        )}

        {/* Empty prompts for upload / video / webcam modes */}
        {sourceMode === 'image' && !activeImageUrl && (
          <div className="flex max-w-sm flex-col items-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-100">Drop a vehicle photograph here</p>
            <p className="mt-1 text-xs text-slate-400">
              Supports JPG, PNG, and WebP traffic or dashcam stills.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Select Vehicle Image
            </button>
          </div>
        )}

        {sourceMode === 'video' && !videoUrl && (
          <div className="flex max-w-sm flex-col items-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300">
              <Video className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-100">Load a traffic or dashcam video</p>
            <p className="mt-1 text-xs text-slate-400">
              Supports MP4, WebM, and MOV. Scrub to any frame or enable automatic interval scanning.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Select Video File
            </button>
          </div>
        )}

        {sourceMode === 'webcam' && !webcamActive && (
          <div className="flex max-w-sm flex-col items-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300">
              <Camera className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-100">Connect Live Camera Feed</p>
            <p className="mt-1 text-xs text-slate-400">
              {webcamError ?? 'Point your device camera at a vehicle or printed plate to capture and read frames.'}
            </p>
            <button
              type="button"
              onClick={onStartWebcam}
              className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Enable Camera
            </button>
          </div>
        )}

        {isProcessing && (
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-md bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-100 border border-slate-700">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-400" />
            <span>Detecting vehicle & extracting plate OCR...</span>
          </div>
        )}
      </div>

      {/* Video or Webcam Transport Bar */}
      {(sourceMode === 'video' && videoUrl) || (sourceMode === 'webcam' && webcamActive) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            {sourceMode === 'video' && videoUrl && (
              <button
                type="button"
                onClick={toggleVideoPlay}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isVideoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isVideoPlaying ? 'Pause' : 'Play'}</span>
              </button>
            )}

            {sourceMode === 'webcam' && webcamActive && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                <span>Camera Active</span>
                <button
                  type="button"
                  onClick={onStopWebcam}
                  className="ml-2 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Stop
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleAutoScan}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoScanActive
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {autoScanActive ? 'Auto-Scan: On (2.5s)' : 'Auto-Scan: Off'}
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setShowCapturedOverlay(true);
                const el = sourceMode === 'video' ? videoRef.current : webcamRef.current;
                if (el) onCaptureVideoFrame(el);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Scan className="h-3.5 w-3.5" />
              <span>Capture & Recognize</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
