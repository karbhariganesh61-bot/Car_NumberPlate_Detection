"""
40. Number Plate Recognition System (ANPR)
Stack: Python + OpenCV + PyTesseract

Lightweight contour-based plate detector & Tesseract OCR processor
for single images, video files, and live camera streams.
"""

import argparse
import re
from pathlib import Path

import cv2
import imutils
import numpy as np
import pytesseract


def sanitize_plate(text: str) -> str:
    cleaned = re.sub(r"[^A-Z0-9 ]+", "", text.upper()).strip()
    return re.sub(r"\s+", " ", cleaned)


def detect_plate_contours(image_bgr: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Use OpenCV bilateral filtering + Canny edges + contour geometry to locate plates."""
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    filtered = cv2.bilateralFilter(gray, 11, 17, 17)
    edged = cv2.Canny(filtered, 30, 200)

    contours = cv2.findContours(edged.copy(), cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    contours = imutils.grab_contours(contours)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:20]

    candidates = []
    img_h, img_w = image_bgr.shape[:2]
    for c in contours:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.018 * peri, True)
        if len(approx) == 4:
            x, y, w, h = cv2.boundingRect(approx)
            aspect = w / float(max(h, 1))
            area_frac = (w * h) / float(max(img_w * img_h, 1))
            if 2.0 <= aspect <= 6.0 and 0.002 <= area_frac <= 0.12:
                candidates.append((x, y, x + w, y + h))
    return candidates


def read_plate_tesseract(plate_crop: np.ndarray) -> str:
    """Apply thresholding and run Tesseract single-line alphanumeric OCR."""
    upscaled = cv2.resize(plate_crop, None, fx=2.2, fy=2.2, interpolation=cv2.INTER_CUBIC)
    gray = cv2.cvtColor(upscaled, cv2.COLOR_BGR2GRAY)
    _, thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    config = "--oem 3 --psm 7 -c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    raw_text = pytesseract.image_to_string(thresh, config=config)
    return sanitize_plate(raw_text)


def process_frame(frame: np.ndarray) -> tuple[np.ndarray, list[str]]:
    annotated = frame.copy()
    found_plates = []
    for x1, y1, x2, y2 in detect_plate_contours(frame):
        crop = frame[y1:y2, x1:x2]
        if crop.size == 0:
            continue
        plate_text = read_plate_tesseract(crop)
        if len(plate_text) >= 4:
            found_plates.append(plate_text)
            cv2.rectangle(annotated, (x1, y1), (x2, y2), (22, 163, 74), 2)
            cv2.putText(
                annotated,
                plate_text,
                (x1, max(24, y1 - 8)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.75,
                (22, 163, 74),
                2,
            )
    return annotated, found_plates


def main() -> None:
    parser = argparse.ArgumentParser(description="ANPR with OpenCV & PyTesseract")
    parser.add_argument("--source", required=True, help="Image/video path or '0' for webcam")
    parser.add_argument("--output", default="tesseract_result.jpg", help="Output image path")
    args = parser.parse_args()

    if args.source != "0" and Path(args.source).suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
        image = cv2.imread(args.source)
        if image is None:
            raise FileNotFoundError(f"Could not read {args.source}")
        annotated, plates = process_frame(image)
        cv2.imwrite(args.output, annotated)
        print("Extracted Plates:", plates)
        return

    cap = cv2.VideoCapture(0 if args.source == "0" else args.source)
    while cap.isOpened():
        ok, frame = cap.read()
        if not ok:
            break
        annotated, plates = process_frame(frame)
        if plates:
            print("Detected:", plates)
        cv2.imshow("Tesseract ANPR (Press Q to quit)", annotated)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break
    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
