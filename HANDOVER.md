# Deepfake Detector — Project Handover

A short video is uploaded in the browser, the backend classifies sampled frames with
EfficientNet-B0 + Grad-CAM, and a temporal aggregator produces one video-level verdict.

Two separate Git repositories are involved (the backend is its own repo, nested inside the
frontend folder):

```
deepfake-detector/            <- frontend repo (public: Sagarshrestha2301/deepfake-detector)
|- src/                       React app (Vite)
|- public/samples/            4 demo videos, 19 MB
|- package.json, vite.config.js, eslint.config.js
|- README.md                  local-setup guide
`- deepfake-detection-api/    <- backend repo (PRIVATE: Sagarshrestha2301/deepfake-detection-backend)
   |- src/                    FastAPI server + training/verification scripts
   |- models/checkpoints/     best.pth + 2 old runs (~159 MB)
   |- config.json             all thresholds/paths/hyperparameters
   |- Dockerfile, Procfile, runtime.txt
   |- requirements.txt
   `- venv/                   NOT tracked (local Python 3.12 env)
```

---

## 1. What it does

Upload a video -> the backend samples 20-60 frames -> runs MTCNN face detection on each ->
EfficientNet-B0 classifies each face crop as REAL/FAKE -> Grad-CAM produces a heatmap showing
*where* the model looked -> per-frame probabilities are pooled into a 14-dimension feature
vector -> a logistic-regression "temporal aggregator" makes one video-level verdict. The UI
shows a verdict banner, a per-frame probability chart, and a clickable heatmap grid.

The model was trained only on **FaceForensics++ C23, Deepfakes manipulation type** — it
detects face-swap deepfakes on short clips, not voice clones, not "any AI video".

## 2. Lines of code (measured from the tracked files, not estimated)

### Frontend — 3,465 lines of app code

| File | Lines |
| --- | --- |
| `src/components/HeatmapGrid.jsx` (grid + lightbox) | 970 |
| `src/App.jsx` (state machine, layout) | 527 |
| `src/components/VideoPreview.jsx` | 382 |
| `src/components/SampleBar.jsx` | 244 |
| `src/components/FrameChart.jsx` | 226 |
| `src/components/VerdictBanner.jsx` | 198 |
| `src/components/StatusBar.jsx` | 198 |
| `src/components/UploadZone.jsx` | 189 |
| `src/App.css` | 184 |
| `src/components/ResultCard.jsx` | 157 |
| `src/index.css` | 105 |
| `src/api.js` (axios wrapper) | 78 |
| `src/main.jsx` | 7 |
| **JSX + JS total** | **3,176 in 11 files** |
| **CSS total** | **289 in 2 files** |

Plus config/docs: `index.html` 16, `package.json` 31, `vite.config.js` 14,
`eslint.config.js` 21, `README.md` 50 -> **3,597 tracked text lines** (media and
`package-lock.json` excluded).

### Backend — 2,457 lines of Python in 14 files

| File | Lines | Role |
| --- | --- | --- |
| `src/app.py` | 673 | FastAPI server, inference pipeline, Grad-CAM serving |
| `src/train.py` | 299 | Training loop (AMP, early stopping, frozen blocks) |
| `src/detect_faces.py` | 198 | MTCNN crop -> 224x224 preprocessing |
| `src/integration_test.py` | 189 | End-to-end pipeline smoke test |
| `download_ffpp.py` | 185 | FaceForensics++ download helper |
| `src/evaluate.py` | 169 | Test-set evaluation, threshold tuning |
| `src/verify_extraction.py` | 168 | Data-check script |
| `src/gradcam.py` | 163 | Standalone Grad-CAM pipeline |
| `src/extract_frames.py` | 110 | Frame sampling from videos |
| `src/dataset.py` | 98 | PyTorch `Dataset` |
| `src/verify_faces.py` | 87 | Data-check script |
| `src/verify_preprocessing.py` | 57 | Data-check script |
| `src/verify_download.py` | 32 | Data-check script |
| `src/verify_env.py` | 29 | Env sanity check |

Plus `config.json` 45, `Dockerfile` 26, `requirements.txt` 19, `README.md` 10,
`Procfile`/`runtime.txt`/`.gitattributes` 3 -> **2,561 tracked text lines**.

### Totals

- **Application code: 5,922 lines** (3,465 frontend + 2,457 backend)
- **Everything text: ~6,158 lines**
- Non-code assets: 159 MB of checkpoints, 19 MB sample videos, 399 MB backend working dir
- Git history: 11 commits (frontend), 32 commits (backend — HF lineage + GitHub lineage merged)
- **Tests: none.** The `verify_*` and `integration_test.py` scripts are manual data/pipeline
  checks, not automated unit tests.

## 3. Tech stack

**Frontend:** React 19.2, Vite 8, axios 1.17, recharts 3.8 (frame chart),
lucide-react 1.17 (icons), clsx. ESLint 10 flat config.

**Backend:** Python 3.11/3.12, FastAPI 0.115 + uvicorn 0.30.6, PyTorch 2.5.1 +
torchvision 0.20.1, timm 1.0.25 (EfficientNet-B0), facenet-pytorch 2.5.3 (MTCNN),
grad-cam 1.5.7, OpenCV 4.8, numpy 1.26.4, scikit-learn + joblib (aggregator), Pillow,
pandas, matplotlib/seaborn.

## 4. Model

From `config.json`: backbone `efficientnet_b0`, pretrained, input 224x224, labels REAL=0 /
FAKE=1, frozen blocks 0-4 (train only the head + last block), batch 16, 10 epochs, lr 1e-4,
weight decay 1e-4, patience 5, AMP on, grad clip 1.0, split 70/15/15, seed 42. 20 frames per
video during training, MTCNN confidence 0.90, min face 40 px, margin 20.

`resolve_checkpoint()` in `app.py` picks `models/checkpoints/best.pth` (17 MB) at startup; the
server will not start without it.

## 5. Detection pipeline (`POST /predict/video`)

1. Validate extension (`.mp4 .avi .mov .mkv .webm`) and size (<= 200 MB)
2. Save upload to `results/uploads/`, delete after processing
3. **Frame extraction** — two passes: a `grab()`-only pass to count *actually decodable* frames
   (container metadata over-reports), then read at evenly spaced indices. If the client sent
   `num_frames`, that count is used verbatim (clamped 20-60); otherwise duration x 1 fps,
   clamped to 20-60.
4. Per frame: MTCNN single-face crop -> EfficientNet-B0 -> softmax -> raw `fake_prob`, plus a
   temperature-scaled `calibrated_confidence` (display only)
5. Grad-CAM on `target_class = 1` (FAKE) -> overlay PNG saved to `results/gradcam/` **and**
   base64-embedded in the response
6. Pool the frame-probability sequence into 14 length-invariant features (mean, max, min, std,
   median, 25/75/90th percentiles, fraction >= 0.5/0.7/0.8/0.9, smoothed max,
   longest run >= 0.80)
7. Logistic-regression aggregator -> `agg_prob` vs its tuned threshold -> verdict

**Thresholds:** per-frame `FAKE_THRESHOLD = 0.8061` and temperature come from
`results/metrics/results.json` when present; `STRONG_FAKE_THR = 0.80`; the fallback video rule
`fake_frame_ratio >= 0.60` is used **only** if `temporal_aggregator.joblib` is missing. That is
the current state — see the caveats in section 10.

## 6. API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/` | index/health text |
| GET | `/health` | `status, device, cuda, checkpoint, gradcam_dir, aggregator_loaded, frame_config{min,max}, thresholds{per_frame_optimal, strong_fake, video_fake_ratio, temperature, aggregator_threshold}` |
| POST | `/predict/video` | multipart: `file` (required), `num_frames` (optional 20-60) |
| GET | `/heatmaps/<file>.png` | static mount of `results/gradcam` |

`VideoResult`: `request_id, verdict, confidence, calibrated_confidence, fake_frame_ratio,
total_frames, fake_frames, processing_time_s, threshold_used, frames[]`

`FrameResult`: `frame_index, fake_prob, calibrated_confidence, prediction, heatmap_b64,
heatmap_path`

CORS is `allow_origins=["*"]`. No auth, no rate limiting, no request queue.

## 7. Frontend behaviour

Single page, no router. `App.jsx` drives a phase machine
`idle -> preview -> uploading -> analysing -> done | error`. Users drag/drop or pick one of four
bundled sample clips, choose a frame count with a slider (20-60, default 30), watch upload
percent, then see: verdict banner, metrics card, recharts per-frame probability line with a
threshold reference line and click-to-jump, and the heatmap grid whose lightbox uses a FLIP
shared-element animation from the clicked cell plus keyboard arrows.

`src/api.js` defaults to the hosted backend at `https://itsmesagar-deepfake-detection-api.hf.space`;
override with `VITE_API_BASE_URL` in `.env.local` (e.g. `http://127.0.0.1:8000` for local work).
The variable is read at **build time**, so a deployed bundle must be rebuilt after changing it.

## 8. Running it locally

```bash
# backend (Python 3.11 or 3.12 — torch 2.5.1 has no 3.13/3.14 wheels)
cd deepfake-detection-api
py -3.12 -m venv venv
./venv/Scripts/python.exe -m pip install -r requirements.txt        # macOS/Linux: ./venv/bin/python
./venv/Scripts/python.exe -m uvicorn src.app:app --host 127.0.0.1 --port 8000

# frontend (from the repo root)
npm install
npm run dev     # http://localhost:5173
```

Check `http://127.0.0.1:8000/health` -> `{"status":"ok", ...}` with `checkpoint` pointing at
`best.pth`. CPU-only: ~5.5-6 s for a 20-frame clip. A CUDA GPU is used automatically if present.

## 9. Deployment remnants

The backend ships a `Dockerfile` (python:3.11-slim + ffmpeg + libgl, port **7860**, HF-Space
style), a `Procfile` (`web: uvicorn src.app:app --host 0.0.0.0 --port $PORT`) and
`runtime.txt` = python-3.11. Checkpoints are tracked through `.gitattributes` (Git LFS).

The frontend has **no** `vercel.json`/`netlify.toml` — deployment was configured in the Vercel
dashboard, so a new owner re-creates that by hand (build `npm run build`, output `dist/`).

## 10. What the next owner must know

1. **Tuned metrics are missing.** `results/metrics/results.json` and
   `temporal_aggregator.joblib` are not in the repo. Startup logs `results.json not found` and
   `temporal_aggregator.joblib not found — falling back to 3-lever heuristic`, so the verdict
   uses the crude ">= 60% of frames look fake" rule rather than the trained aggregator.
   Restoring those two files from the original training run is the single biggest quality win
   available.
2. **Training needs FaceForensics++** — license-gated and not redistributable.
   `download_ffpp.py` expects the official layout under `data/ffpp`; without it only inference
   is possible.
3. **Python version is pinned by torch 2.5.1** — 3.11/3.12 only. Newer interpreters fail to
   install torch.
4. `requirements.txt` was originally committed as UTF-16; it is now UTF-8 and **must stay
   UTF-8** or pip cannot parse it.
5. `grad-cam >= 1.5` requires an explicit `targets=` argument, otherwise every `/predict` call
   raises `TypeError: BaseCAM.__call__() missing 1 required positional argument: 'targets'`.
   Already fixed in `src/app.py` via `GRADCAM_TARGETS`.
6. Stray dependencies: `flasks` (installs an unused `flasks-0.1.0`) and both `opencv-python` and
   `opencv-python-headless` pinned simultaneously — both are redundant.
7. **No tests, no CI, no Python linting.** Only `npx eslint .` on the frontend.
8. Heatmap PNGs accumulate forever in `results/gradcam/` — no cleanup job.
9. One face per frame (`keep_all=False`), no audio analysis, English-only UI, no API auth.
10. Model scope is narrow: FF++ Deepfakes only, C23 compression, 224 px face crops. Expect weak
    results on other manipulation types, heavy compression, tiny faces, or non-frontal footage.
11. Two Git lineages were merged in the backend repo (Hugging Face origin + GitHub). The GitHub
    remote is named `github`; `origin` still points at the Hugging Face Space. Remotes use HTTPS
    because the original machine had no SSH key — switch with
    `git remote set-url github git@github.com:Sagarshrestha2301/deepfake-detection-backend.git`
    once a key exists.
12. `.claude/` (local tooling, 4.3 MB) and `deepfake-detection-api/` are git-ignored in the
    frontend repo so the two repositories stay separate.

## 11. Handover package

Give the new owner:

- Collaborator access to both GitHub repos (the backend repo is currently **private**).
- The `results/metrics/` artifacts if they still exist (`results.json`,
  `temporal_aggregator.joblib`).
- A note about FaceForensics++ access if retraining is planned.
- This document.

Everything else is reproducible from the code.
