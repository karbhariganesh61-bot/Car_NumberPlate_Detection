"""
40. Number Plate Recognition System (ANPR)
Stack: Python + OpenCV + YOLOv8 (Ultralytics) + EasyOCR

Procedure:
  1. Capture vehicle image or video frame
  2. Detect vehicle / license plate region with YOLO + contour refinement and crop
  3. Apply OpenCV preprocessing (grayscale, bilateral filter, CLAHE, Otsu threshold) + EasyOCR
  4. Output cleaned plate number, annotated image, and CSV log
"""

import argparse
import csv
import os
import re
from datetime import datetime
from pathlib import Path

import cv2
import easyocr
import numpy as np
from ultralytics import YOLO


# Vehicle class IDs in COCO (car=2, motorcycle=3, bus=5, truck=7)
VEHICLE_CLASSES = {2, 3, 5, 7}


def clean_plate_text(raw_text: str) -> str:
    """Normalize OCR text to uppercase alphanumeric plate characters."""
    cleaned = re.sub(r"[^A-Z0-9 ]+", "", raw_text.upper()).strip()
    return re.sub(r"\s+", " ", cleaned)


def preprocess_plate_crop(crop_bgr: np.ndarray) -> np.ndarray:
    """Apply OpenCV preprocessing to maximize OCR contrast on license plates."""
    upscaled = cv2.resize(crop_bgr, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
    gray = cv2.cvtColor(upscaled, cv2.COLOR_BGR2GRAY)
    denoised = cv2.bilateralFilter(gray, d=11, sigmaColor=17, sigmaSpace=17)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)
    _, binary = cv2.threshold(enhanced, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return binary


def locate_plate_contour(vehicle_roi: np.ndarray):
    """Fallback OpenCV rectangular contour detector inside a YOLO vehicle crop."""
    gray = cv2.cvtColor(vehicle_roi, cv2.COLOR_BGR2GRAY)
    blur = cv2.bilateralFilter(gray, 11, 17, 17)
    edges = cv2.Canny(blur, 30, 200)
    contours, _ = cv2.findContours(edges.copy(), cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:15]

    roi_h, roi_w = vehicle_roi.shape[:2]
    for contour in contours:
        peri = cv2.arcLength(contour, True)
        approx = cv2.approxPolyDP(contour, 0.018 * peri, True)
        if len(approx) == 4:
            x, y, w, h = cv2.boundingRect(approx)
            aspect = w / float(max(h, 1))
            area_ratio = (w * h) / float(max(roi_w * roi_h, 1))
            if 2.0 <= aspect <= 5.8 and 0.005 <= area_ratio <= 0.18:
                return x, y, x + w, y + h
    return None


def run_anpr_on_frame(
    frame: np.ndarray,
    yolo_model: YOLO,
    ocr_reader: easyocr.Reader,
    plate_model: YOLO | None = None,
) -> tuple[np.ndarray, list[dict]]:
    annotated = frame.copy()
    detections = []

    # Step 2a: If a dedicated YOLO license-plate weight is provided, use it directly
    if plate_model is not None:
        results = plate_model(frame, conf=0.35, verbose=False)[0]
        for box in results.boxes:
            x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
            crop = frame[max(0, y1):y2, max(0, x1):x2]
            if crop.size == 0:
                continue
            processed = preprocess_plate_crop(crop)
            ocr_hits = ocr_reader.readtext(processed, allowlist="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ")
            if not ocr_hits:
                ocr_hits = ocr_reader.readtext(crop, allowlist="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ")
            if ocr_hits:
                best_text = clean_plate_text(" ".join(hit[1] for hit in ocr_hits))
                avg_conf = float(np.mean([hit[2] for hit in ocr_hits])) * 100.0
                if len(best_text) >= 4:
                    detections.append({
                        "plate": best_text,
                        "confidence": round(avg_conf, 1),
                        "bbox": (x1, y1, x2, y2),
                    })
                    cv2.rectangle(annotated, (x1, y1), (x2, y2), (235, 99, 37), 2)
                    cv2.putText(
                        annotated,
                        f"{best_text} ({avg_conf:.0f}%)",
                        (x1, max(24, y1 - 8)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.7,
                        (235, 99, 37),
                        2,
                    )
        return annotated, detections

    # Step 2b: Generic YOLOv8 vehicle detection + OpenCV plate localization
    vehicle_results = yolo_model(frame, conf=0.40, verbose=False)[0]
    for box in vehicle_results.boxes:
        cls_id = int(box.cls[0])
        if cls_id not in VEHICLE_CLASSES:
            continue
        vx1, vy1, vx2, vy2 = map(int, box.xyxy[0].tolist())
        cv2.rectangle(annotated, (vx1, vy1), (vx2, vy2), (148, 163, 184), 1)

        vehicle_roi = frame[max(0, vy1):vy2, max(0, vx1):vx2]
        if vehicle_roi.size == 0:
            continue

        plate_rect = locate_plate_contour(vehicle_roi)
        if plate_rect is not None:
            px1, py1, px2, py2 = plate_rect
            gx1, gy1, gx2, gy2 = vx1 + px1, vy1 + py1, vx1 + px2, vy1 + py2
            plate_crop = frame[gy1:gy2, gx1:gx2]
        else:
            # Fallback: scan lower half of vehicle ROI with EasyOCR
            roi_h = vehicle_roi.shape[0]
            plate_crop = vehicle_roi[roi_h // 2 :, :]
            gx1, gy1, gx2, gy2 = vx1, vy1 + roi_h // 2, vx2, vy2

        if plate_crop.size == 0:
            continue

        # Step 3: Apply OpenCV preprocessing + EasyOCR
        processed = preprocess_plate_crop(plate_crop)
        ocr_hits = ocr_reader.readtext(processed, allowlist="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ")
        if not ocr_hits:
            ocr_hits = ocr_reader.readtext(plate_crop, allowlist="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ")

        if ocr_hits:
            best_text = clean_plate_text(" ".join(hit[1] for hit in ocr_hits))
            avg_conf = float(np.mean([hit[2] for hit in ocr_hits])) * 100.0
            if len(best_text) >= 4:
                detections.append({
                    "plate": best_text,
                    "confidence": round(avg_conf, 1),
                    "bbox": (gx1, gy1, gx2, gy2),
                })
                cv2.rectangle(annotated, (gx1, gy1), (gx2, gy2), (235, 99, 37), 2)
                cv2.putText(
                    annotated,
                    f"{best_text} ({avg_conf:.0f}%)",
                    (gx1, max(24, gy1 - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.75,
                    (235, 99, 37),
                    2,
                )

    return annotated, detections


def save_csv_log(records: list[dict], csv_path: Path) -> None:
    file_exists = csv_path.exists()
    with csv_path.open("a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["timestamp", "source", "plate", "confidence", "bbox"])
        if not file_exists:
            writer.writeheader()
        writer.writerows(records)


def main() -> None:
    parser = argparse.ArgumentParser(description="ANPR with YOLOv8, OpenCV, and EasyOCR")
    parser.add_argument("--source", required=True, help="Path to image, video file, or '0' for webcam")
    parser.add_argument("--plate-weights", default=None, help="Optional custom YOLOv8 license-plate .pt weights")
    parser.add_argument("--out-dir", default="anpr_outputs", help="Directory for annotated outputs and CSV log")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    csv_path = out_dir / "detections.csv"

    yolo_model = YOLO("yolov8n.pt")
    plate_model = YOLO(args.plate_weights) if args.plate_weights else None
    ocr_reader = easyocr.Reader(["en"], gpu=False)

    is_webcam = args.source == "0"
    is_image = not is_webcam and Path(args.source).suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

    if is_image:
        # Step 1: Capture vehicle image
        frame = cv2.imread(args.source)
        if frame is None:
            raise FileNotFoundError(f"Could not load image: {args.source}")
        annotated, detections = run_anpr_on_frame(frame, yolo_model, ocr_reader, plate_model)
        out_image = out_dir / f"annotated_{Path(args.source).name}"
        cv2.imwrite(str(out_image), annotated)

        now = datetime.now().isoformat(timespec="seconds")
        log_rows = [
            {
                "timestamp": now,
                "source": os.path.basename(args.source),
                "plate": d["plate"],
                "confidence": d["confidence"],
                "bbox": str(d["bbox"]),
            }
            for d in detections
        ]
        if log_rows:
            save_csv_log(log_rows, csv_path)
        print(f"Detected plates: {detections}")
        print(f"Saved annotated image to {out_image}")
        return

    # Video or webcam stream
    cap = cv2.VideoCapture(0 if is_webcam else args.source)
    if not cap.isOpened():
        raise RuntimeError(f"Unable to open video source: {args.source}")

    frame_idx = 0
    seen_plates: set[str] = set()
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frame_idx += 1
            if frame_idx % 5 != 0:
                continue

            annotated, detections = run_anpr_on_frame(frame, yolo_model, ocr_reader, plate_model)
            now = datetime.now().isoformat(timespec="seconds")
            new_rows = []
            for d in detections:
                if d["plate"] not in seen_plates:
                    seen_plates.add(d["plate"])
                    new_rows.append({
                        "timestamp": now,
                        "source": "webcam" if is_webcam else os.path.basename(args.source),
                        "plate": d["plate"],
                        "confidence": d["confidence"],
                        "bbox": str(d["bbox"]),
                    })
                    print(f"[{now}] Plate Recognized: {d['plate']} ({d['confidence']}%)")
            if new_rows:
                save_csv_log(new_rows, csv_path)

            cv2.imshow("PlateVision ANPR (Press Q to quit)", annotated)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
