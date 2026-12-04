export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export interface PlateDetection {
  plateText: string;
  rawOcr: string;
  confidence: number;
  plateBox: BoundingBox;
  vehicleBox: BoundingBox;
  vehicleType: string;
  vehicleColor: string;
  plateStyle: string;
  regionHint: string;
  notes: string;
}

export interface PlateFiltersPreview {
  originalCropUrl: string;
  grayscaleUrl: string;
  claheUrl: string;
  thresholdUrl: string;
  widthPx: number;
  heightPx: number;
  otsuThreshold: number;
  contrastScore: number;
}

export interface ProcessedDetection extends PlateDetection {
  id: string;
  preview: PlateFiltersPreview | null;
}

export type SourceMode = 'samples' | 'image' | 'video' | 'webcam';
export type OcrProfile = 'easyocr' | 'tesseract';
export type WorkspaceView = 'workstation' | 'ledger' | 'python';

export interface SampleVehicle {
  id: string;
  title: string;
  context: string;
  imageUrl: string;
  expectedFormat: string;
}

export interface LedgerEntry {
  id: string;
  plateText: string;
  rawOcr: string;
  confidence: number;
  vehicleType: string;
  vehicleColor: string;
  plateStyle: string;
  regionHint: string;
  sourceMode: SourceMode;
  sourceLabel: string;
  ocrProfile: OcrProfile;
  timestamp: string;
  latencyMs: number;
  cropThumbnailUrl: string;
}

export interface PythonFileItem {
  filename: string;
  title: string;
  subtitle: string;
  language: string;
  content: string;
}
