# Number Plate Recognition System (ANPR) — Python Reference Pipeline

This directory contains the standalone Python + OpenCV + YOLO + EasyOCR / Tesseract implementation of the 4-stage ANPR workflow:

1. **Capture vehicle image** — Reads still images, MP4/AVI video streams, or live webcam frames via OpenCV (`cv2.VideoCapture`).
2. **Detect and crop the plate** — Runs YOLOv8 object detection (`ultralytics.YOLO`) paired with OpenCV edge & contour geometry (`cv2.Canny`, `cv2.findContours`) to isolate and crop the license plate region.
3. **Apply OCR** — Enhances the cropped plate using `cv2.cvtColor`, bilateral denoising, CLAHE histogram equalization, and Otsu binary thresholding before running EasyOCR or PyTesseract.
4. **Output the plate number** — Formats alphanumeric characters, annotates bounding boxes onto the output frame, and logs timestamped reads to `anpr_outputs/detections.csv`.

## Quick Start

```bash
pip install -r requirements.txt

# Note: For PyTesseract, also install the system tesseract-ocr binary:
# Ubuntu/Debian: sudo apt-get install tesseract-ocr
# macOS:         brew install tesseract
```

### Run with YOLOv8 + OpenCV + EasyOCR

```bash
# Single image
python anpr_yolo_easyocr.py --source vehicle.jpg

# Video file
python anpr_yolo_easyocr.py --source traffic_clip.mp4

# Live webcam
python anpr_yolo_easyocr.py --source 0

# With a dedicated license plate YOLO weight file
python anpr_yolo_easyocr.py --source vehicle.jpg --plate-weights license_plate_detector.pt
```

### Run with OpenCV Contours + PyTesseract

```bash
python anpr_tesseract_video.py --source vehicle.jpg --output annotated.jpg
```
