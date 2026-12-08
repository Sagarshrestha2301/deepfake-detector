# Deepfake Detector

React (Vite) frontend + FastAPI backend that runs EfficientNet-B0 + Grad-CAM on video frames.

- `src/` — frontend (Vite dev server on port 5173)
- `deepfake-detection-api/` — backend (FastAPI/uvicorn on port 8000)

## What the backend needs

| Item | Where | Required |
| --- | --- | --- |
| Trained checkpoint (`best.pth`, ~17 MB) | `deepfake-detection-api/models/checkpoints/best.pth` | yes — server won't start without it |
| `config.json` | `deepfake-detection-api/config.json` | yes |
| Tuned threshold + temporal aggregator | `deepfake-detection-api/results/metrics/results.json`, `temporal_aggregator.joblib` | optional — falls back to `FAKE_THRESHOLD=0.8061` and the 3-lever heuristic |
| Python **3.11/3.12** + deps | `deepfake-detection-api/venv` | yes (PyTorch 2.5.1 has no Python 3.14 wheels) |
| `data/`, `ffpp` dataset | — | not needed for inference, only for training |

## Backend setup

```bash
cd deepfake-detection-api

# Python 3.12 (3.11 also works; 3.13/3.14 will not install torch==2.5.1)
py -3.12 -m venv venv                 # macOS/Linux: python3.12 -m venv venv
./venv/Scripts/python.exe -m pip install -r requirements.txt
# macOS/Linux: ./venv/bin/python -m pip install -r requirements.txt

# Run from the project root (deepfake-detection-api/), NOT from src/
./venv/Scripts/python.exe -m uvicorn src.app:app --host 127.0.0.1 --port 8000
```

Check it: <http://127.0.0.1:8000/health> → `{"status":"ok", ...}` with `checkpoint` pointing at `best.pth`.

The model runs on CPU when no CUDA GPU is present (~6 s for a 20-frame clip).

## Frontend setup

```bash
# from the repo root
npm install
npm run dev          # http://localhost:5173
```

`src/api.js` defaults to the hosted backend at `https://itsmesagar-deepfake-detection-api.hf.space`. To point it
at a local server instead, create `.env.local` with `VITE_API_BASE_URL=http://127.0.0.1:8000` and
restart `npm run dev`.

## Notes

- `deepfake-detection-api/requirements.txt` must stay UTF-8; it was committed as UTF-16 and pip cannot parse that.
- `grad-cam` >= 1.5 requires an explicit `targets` argument in `src/app.py` (FAKE class = index 1).
