# PlateVision ANPR — Automatic Number Plate Recognition System

Full-stack Automatic Number Plate Recognition (ANPR) workstation built with React, TypeScript, Express, Tailwind CSS, and Gemini Vision, paired with standalone Python scripts using OpenCV, YOLOv8, EasyOCR, and PyTesseract.

## Project Structure

- `src/` — React + TypeScript ANPR workstation (image upload, video frame capture, live webcam, HTML5 Canvas plate cropping & Otsu preprocessing, searchable Plate Ledger with CSV/JSON export)
- `server.ts` — Express + Vite backend handling `/api/anpr/recognize`, `/api/python-files`, and `/api/export-project-zip`
- `python/` — Standalone Python OpenCV + YOLOv8 + EasyOCR and PyTesseract scripts (`anpr_yolo_easyocr.py`, `anpr_tesseract_video.py`, `requirements.txt`)

## Run in VS Code (Web App)

1. Extract the ZIP folder and open it in VS Code (`code .`).
2. Copy `.env.example` to `.env` and add your `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
3. Install dependencies and start the development server:
   ```bash
   npm install
   npm run dev
   ```
4. Open `http://localhost:3000` in your browser.

## Run Standalone Python Pipeline

```bash
cd python
pip install -r requirements.txt
python anpr_yolo_easyocr.py --source path/to/vehicle.jpg
```

See `python/README.md` for video and webcam CLI options.

## Upload to GitHub

```bash
git init
git add .
git commit -m "Initial commit: PlateVision ANPR system"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
