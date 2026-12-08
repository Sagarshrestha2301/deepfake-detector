/**
 * HeatmapGrid.jsx
 * Minimalist 4-column Grad-CAM explainability grid with an uncluttered
 * frosted-glass lightbox supporting click, keyboard, swipe/drag, and
 * thumbnail filmstrip navigation.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'fake', label: 'Fake' },
  { id: 'real', label: 'Real' },
];

const SORTS = [
  { id: 'prob_desc', label: 'Highest fake risk' },
  { id: 'prob_asc', label: 'Lowest fake risk' },
  { id: 'frame_asc', label: 'Timeline order' },
];

export function HeatmapGrid({
  frames = [],
  threshold = 0.5,
  selectedFrameIndex,
  onSelectFrame,
}) {
  const [internalFrameIndex, setInternalFrameIndex] = useState(null);
  const [filter, setFilter] = useState('all');
  const [sortBy, setSortBy] = useState('prob_desc');
  const cellRefs = useRef(new Map());
  const returnFocusIndexRef = useRef(null);

  const isControlled = onSelectFrame !== undefined;
  const activeFrameIndex = isControlled ? selectedFrameIndex : internalFrameIndex;
  const setActiveFrameIndex = isControlled ? onSelectFrame : setInternalFrameIndex;

  const fakeCount = frames.filter((f) => f.prediction === 'FAKE').length;
  const realCount = frames.length - fakeCount;

  const sortFrames = useCallback(
    (list) =>
      [...list].sort((a, b) => {
        if (sortBy === 'prob_asc') return a.fake_prob - b.fake_prob;
        if (sortBy === 'frame_asc') return a.frame_index - b.frame_index;
        return b.fake_prob - a.fake_prob;
      }),
    [sortBy]
  );

  const filtered = frames.filter((f) => {
    if (filter === 'fake') return f.prediction === 'FAKE';
    if (filter === 'real') return f.prediction === 'REAL';
    return true;
  });

  const sorted = sortFrames(filtered);

  const lightboxFrames =
    activeFrameIndex != null && !sorted.some((f) => f.frame_index === activeFrameIndex)
      ? sortFrames(frames)
      : sorted;

  const lightboxIndex =
    activeFrameIndex != null
      ? lightboxFrames.findIndex((f) => f.frame_index === activeFrameIndex)
      : -1;

  const openLightbox = useCallback(
    (frameIndex) => {
      returnFocusIndexRef.current = frameIndex;
      setActiveFrameIndex(frameIndex);
    },
    [setActiveFrameIndex]
  );

  const closeLightbox = useCallback(() => {
    const frameIdx = returnFocusIndexRef.current ?? activeFrameIndex;
    setActiveFrameIndex(null);
    returnFocusIndexRef.current = null;
    if (frameIdx != null) {
      requestAnimationFrame(() => {
        cellRefs.current.get(frameIdx)?.focus();
      });
    }
  }, [activeFrameIndex, setActiveFrameIndex]);

  const goToIndex = useCallback(
    (nextIndex) => {
      if (!lightboxFrames.length) return;
      const wrapped =
        ((nextIndex % lightboxFrames.length) + lightboxFrames.length) %
        lightboxFrames.length;
      setActiveFrameIndex(lightboxFrames[wrapped].frame_index);
    },
    [lightboxFrames, setActiveFrameIndex]
  );

  const goPrev = useCallback(() => {
    if (lightboxIndex < 0 || !lightboxFrames.length) return;
    const prev = (lightboxIndex - 1 + lightboxFrames.length) % lightboxFrames.length;
    setActiveFrameIndex(lightboxFrames[prev].frame_index);
  }, [lightboxIndex, lightboxFrames, setActiveFrameIndex]);

  const goNext = useCallback(() => {
    if (lightboxIndex < 0 || !lightboxFrames.length) return;
    const next = (lightboxIndex + 1) % lightboxFrames.length;
    setActiveFrameIndex(lightboxFrames[next].frame_index);
  }, [lightboxIndex, lightboxFrames, setActiveFrameIndex]);

  return (
    <section className="hm-section" aria-labelledby="hm-heading">
      {/* Minimal Header + Inline Gradient Scale */}
      <div className="hm-header">
        <div className="hm-header__copy">
          <p className="hm-eyebrow">Explainability</p>
          <h3 id="hm-heading" className="hm-title">
            Grad‑CAM heatmaps
          </h3>
          <p className="hm-sub">
            {frames.length} evenly‑spaced frames. Warm regions highlight areas
            influencing a fake score. Click any frame to inspect full size.
          </p>
        </div>

        <div className="hm-legend" aria-label="Grad-CAM attention scale from low to high">
          <span className="hm-legend__label">Low</span>
          <div className="hm-legend__bar" aria-hidden="true" />
          <span className="hm-legend__label">High influence</span>
        </div>
      </div>

      {/* Clean Filter & Sort Controls */}
      <div className="hm-controls">
        <div className="hm-filters" role="tablist" aria-label="Filter frames by prediction">
          {FILTERS.map((f) => {
            const count =
              f.id === 'fake' ? fakeCount : f.id === 'real' ? realCount : frames.length;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`hm-filter-btn hm-filter-btn--${f.id} ${active ? 'is-active' : ''}`}
                onClick={() => setFilter(f.id)}
              >
                <span>{f.label}</span>
                <span className="hm-filter-btn__count">{count}</span>
              </button>
            );
          })}
        </div>

        <select
          className="hm-sort-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort frames"
        >
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Grid or Actionable Empty State */}
      {sorted.length === 0 ? (
        <div className="hm-empty" role="status">
          <p className="hm-empty__title">
            No {filter === 'fake' ? 'fake' : 'real'} frames
          </p>
          <p className="hm-empty__desc">
            {filter === 'fake'
              ? `All ${frames.length} frames scored below the ${(threshold * 100).toFixed(0)}% threshold.`
              : `All ${frames.length} frames scored at or above the ${(threshold * 100).toFixed(0)}% threshold.`}
          </p>
          <button
            type="button"
            className="hm-empty__btn"
            onClick={() => setFilter('all')}
          >
            <RotateCcw size={13} />
            Show all {frames.length} frames
          </button>
        </div>
      ) : (
        <div className="hm-grid">
          {sorted.map((frame) => (
            <HeatmapCell
              key={frame.frame_index}
              frame={frame}
              buttonRef={(el) => {
                if (el) cellRefs.current.set(frame.frame_index, el);
                else cellRefs.current.delete(frame.frame_index);
              }}
              onClick={() => openLightbox(frame.frame_index)}
            />
          ))}
        </div>
      )}

      {/* Viewport-Portaled Minimalist Lightbox */}
      {lightboxIndex >= 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <Lightbox
            frames={lightboxFrames}
            totalAllFrames={frames.length}
            index={lightboxIndex}
            onClose={closeLightbox}
            onPrev={goPrev}
            onNext={goNext}
            onSelect={goToIndex}
          />,
          document.body
        )}
    </section>
  );
}

// ─── Minimal Grid Cell ───────────────────────────────────────────────────

function HeatmapCell({ frame, onClick, buttonRef }) {
  const isFake = frame.prediction === 'FAKE';
  const pct = (frame.fake_prob * 100).toFixed(1);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`hm-cell ${isFake ? 'hm-cell--fake' : ''}`}
      onClick={onClick}
      aria-label={`Inspect frame ${frame.frame_index + 1}, ${frame.prediction}, ${pct}% fake probability`}
    >
      <div className="hm-cell__img-wrap">
        <img
          src={`data:image/png;base64,${frame.heatmap_b64}`}
          alt={`Frame ${frame.frame_index + 1} Grad-CAM heatmap`}
          className="hm-cell__img"
          loading="lazy"
        />
      </div>

      <div className="hm-cell__footer">
        <span className="hm-cell__frame">Frame {frame.frame_index + 1}</span>
        <span className={`hm-cell__status ${isFake ? 'is-fake' : 'is-real'}`}>
          <span className="hm-cell__dot" aria-hidden="true" />
          {isFake ? `FAKE ${pct}%` : `${pct}%`}
        </span>
      </div>
    </button>
  );
}

// ─── Minimalist Frosted-Glass Lightbox ───────────────────────────────────

function Lightbox({
  frames,
  totalAllFrames,
  index,
  onClose,
  onPrev,
  onNext,
  onSelect,
}) {
  const frame = frames[index];
  const isFake = frame.prediction === 'FAKE';
  const pct = (frame.fake_prob * 100).toFixed(1);
  const total = frames.length;

  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const dragStartRef = useRef(null);

  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Lock page scroll & move focus into dialog
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard navigation + focus trap (WCAG 2.1 AA)
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      } else if (e.key === 'Home') {
        e.preventDefault();
        onSelect(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        onSelect(total - 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onPrev, onNext, onSelect, onClose, total]);

  // Pointer / Touch swipe handlers
  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setIsDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDragOffset(Math.max(-140, Math.min(140, dx)));
    }
  };

  const finishSwipe = (e) => {
    if (!dragStartRef.current) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const dx = e.clientX - dragStartRef.current.x;
    const elapsed = Date.now() - dragStartRef.current.time;
    const wasTap = Math.abs(dx) < 8 && elapsed < 300;

    if (Math.abs(dx) > 48 && total > 1) {
      if (dx > 0) onPrev();
      else onNext();
    } else if (wasTap && total > 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.clientX - rect.left < rect.width / 2) onPrev();
      else onNext();
    }

    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  const cancelSwipe = (e) => {
    if (e?.currentTarget?.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  return (
    <div
      ref={dialogRef}
      className="hm-lightbox"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Frame ${frame.frame_index + 1} full size heatmap viewer`}
    >
      <button
        ref={closeBtnRef}
        type="button"
        className="hm-lb-close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close full-size viewer (Escape)"
      >
        <X size={18} strokeWidth={1.8} />
      </button>

      {total > 1 && (
        <button
          type="button"
          className="hm-lb-nav hm-lb-nav--prev"
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
          aria-label="Previous frame"
        >
          <ChevronLeft size={22} strokeWidth={1.6} />
        </button>
      )}

      <figure className="hm-lb-figure" onClick={(e) => e.stopPropagation()}>
        <div
          className={`hm-lb-img-frame${isDragging ? ' is-dragging' : ''}`}
          style={{
            transform: dragOffset ? `translateX(${dragOffset}px)` : undefined,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishSwipe}
          onPointerCancel={cancelSwipe}
        >
          <img
            key={frame.frame_index}
            src={`data:image/png;base64,${frame.heatmap_b64}`}
            alt={`Frame ${frame.frame_index + 1} Grad-CAM heatmap — ${frame.prediction} with ${pct}% probability`}
            className="hm-lb-img"
            draggable={false}
          />
        </div>

        <figcaption className="hm-lb-caption" aria-live="polite">
          <span className="hm-lb-caption__frame">
            Frame {frame.frame_index + 1} of {totalAllFrames}
          </span>
          <span className="hm-lb-caption__sep" aria-hidden="true">·</span>
          <span className={`hm-lb-caption__verdict ${isFake ? 'is-fake' : 'is-real'}`}>
            {frame.prediction}
          </span>
          <span className="hm-lb-caption__sep" aria-hidden="true">·</span>
          <span className="hm-lb-caption__prob">{pct}%</span>
        </figcaption>
      </figure>

      {total > 1 && (
        <button
          type="button"
          className="hm-lb-nav hm-lb-nav--next"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          aria-label="Next frame"
        >
          <ChevronRight size={22} strokeWidth={1.6} />
        </button>
      )}
    </div>
  );
}

// ─── Scoped Minimalist Styles ────────────────────────────────────────────

const STYLE_ID = 'hm-explainability-styles';
if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* ── Section Container ── */
    .hm-section {
      background: #ffffff;
      border-top: 1px solid rgba(0, 0, 0, 0.08);
      padding: 40px 0 0;
      margin-bottom: 56px;
    }

    .hm-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 20px;
      margin-bottom: 24px;
    }

    .hm-header__copy {
      max-width: 540px;
    }

    .hm-eyebrow {
      font-family: "SF Mono", "Space Mono", "IBM Plex Mono", monospace;
      font-size: 11px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #6e6e73;
      margin: 0 0 8px;
      font-weight: 500;
    }

    .hm-title {
      font-family: "SF Pro Display", "Inter", "DM Sans", -apple-system, sans-serif;
      font-size: clamp(1.6rem, 3.6vw, 2.2rem);
      font-weight: 200;
      letter-spacing: -0.03em;
      line-height: 1.1;
      color: #1d1d1f;
      margin: 0 0 8px;
    }

    .hm-sub {
      font-size: 14px;
      font-weight: 300;
      color: #6e6e73;
      line-height: 1.6;
      margin: 0;
    }

    /* ── Inline Color Scale ── */
    .hm-legend {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding-bottom: 4px;
    }
    .hm-legend__bar {
      width: 72px;
      height: 5px;
      border-radius: 999px;
      background: linear-gradient(90deg, #2563eb 0%, #06b6d4 35%, #facc15 68%, #d14343 100%);
    }
    .hm-legend__label {
      font-size: 11px;
      color: #6e6e73;
      font-weight: 400;
    }

    /* ── Controls ── */
    .hm-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 24px;
    }

    .hm-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .hm-filter-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 34px;
      padding: 6px 14px;
      border-radius: 999px;
      border: 0.5px solid rgba(0, 0, 0, 0.12);
      background: transparent;
      color: #1d1d1f;
      font-family: "SF Pro Text", "Inter", "DM Sans", sans-serif;
      font-size: 12.5px;
      font-weight: 400;
      cursor: pointer;
      transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
    }
    .hm-filter-btn:hover {
      background: rgba(0, 0, 0, 0.03);
      border-color: rgba(0, 0, 0, 0.22);
    }
    .hm-filter-btn:focus-visible {
      outline: 2px solid #1d1d1f;
      outline-offset: 2px;
    }

    .hm-filter-btn__count {
      font-family: "SF Mono", "Space Mono", monospace;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
      color: #6e6e73;
    }

    .hm-filter-btn--all.is-active {
      background: #1d1d1f;
      border-color: #1d1d1f;
      color: #ffffff;
    }
    .hm-filter-btn--all.is-active .hm-filter-btn__count {
      color: rgba(255, 255, 255, 0.72);
    }

    .hm-filter-btn--fake.is-active {
      background: rgba(209, 67, 67, 0.08);
      border-color: rgba(209, 67, 67, 0.45);
      color: #b91c1c;
      font-weight: 500;
    }
    .hm-filter-btn--fake.is-active .hm-filter-btn__count {
      color: #b91c1c;
    }

    .hm-filter-btn--real.is-active {
      background: rgba(29, 122, 76, 0.08);
      border-color: rgba(29, 122, 76, 0.45);
      color: #1D7A4C;
      font-weight: 500;
    }
    .hm-filter-btn--real.is-active .hm-filter-btn__count {
      color: #1D7A4C;
    }

    .hm-sort-select {
      min-height: 34px;
      padding: 6px 14px;
      border-radius: 999px;
      border: 0.5px solid rgba(0, 0, 0, 0.12);
      background: #ffffff;
      color: #1d1d1f;
      font-family: "SF Pro Text", "Inter", "DM Sans", sans-serif;
      font-size: 12.5px;
      cursor: pointer;
      outline: none;
      transition: border-color 0.16s ease;
    }
    .hm-sort-select:hover,
    .hm-sort-select:focus-visible {
      border-color: rgba(0, 0, 0, 0.35);
    }

    /* ── Empty State ── */
    .hm-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 6px;
      padding: 44px 20px;
      border-radius: 14px;
      border: 0.5px dashed rgba(0, 0, 0, 0.14);
      background: #fafafa;
    }
    .hm-empty__title {
      font-size: 14px;
      font-weight: 500;
      color: #1d1d1f;
      margin: 0;
    }
    .hm-empty__desc {
      font-size: 13px;
      font-weight: 300;
      color: #6e6e73;
      max-width: 360px;
      margin: 0 0 8px;
    }
    .hm-empty__btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 999px;
      border: 0.5px solid rgba(0, 0, 0, 0.15);
      background: #ffffff;
      color: #1d1d1f;
      font-size: 12.5px;
      cursor: pointer;
      transition: background 0.15s ease;
    }
    .hm-empty__btn:hover {
      background: rgba(0, 0, 0, 0.03);
    }

    /* ── Clean 4-Column Grid ── */
    .hm-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 18px;
    }

    .hm-cell {
      background: #ffffff;
      border-radius: 12px;
      overflow: hidden;
      cursor: pointer;
      border: 0.5px solid rgba(0, 0, 0, 0.1);
      padding: 0;
      display: flex;
      flex-direction: column;
      text-align: left;
      transition: transform 0.22s cubic-bezier(0.2, 0, 0, 1),
                  box-shadow 0.22s ease,
                  border-color 0.22s ease;
    }
    .hm-cell--fake {
      border: 1.5px solid rgba(209, 67, 67, 0.48);
    }
    .hm-cell:hover {
      transform: translateY(-2px);
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08);
      border-color: rgba(0, 0, 0, 0.24);
    }
    .hm-cell--fake:hover {
      border-color: rgba(209, 67, 67, 0.8);
    }
    .hm-cell:focus-visible {
      outline: 2px solid #1d1d1f;
      outline-offset: 2px;
    }

    .hm-cell__img-wrap {
      position: relative;
      aspect-ratio: 1;
      width: 100%;
      overflow: hidden;
      background: #0f172a;
    }
    .hm-cell__img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 0.35s ease;
    }
    .hm-cell:hover .hm-cell__img {
      transform: scale(1.03);
    }

    .hm-cell__footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      width: 100%;
      padding: 9px 11px;
      background: #ffffff;
      border-top: 0.5px solid rgba(0, 0, 0, 0.06);
    }
    .hm-cell__frame {
      font-size: 12px;
      color: #6e6e73;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }
    .hm-cell__status {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11.5px;
      font-weight: 500;
      font-family: "SF Mono", "Space Mono", monospace;
      font-variant-numeric: tabular-nums;
    }
    .hm-cell__status.is-fake {
      color: #b91c1c;
    }
    .hm-cell__status.is-real {
      color: #1D7A4C;
    }
    .hm-cell__dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: currentColor;
    }

    /* ── Minimalist Frosted-Glass Lightbox ── */
    .hm-lightbox {
      position: fixed;
      inset: 0;
      z-index: 9999;
      width: 100vw;
      height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px clamp(64px, 8vw, 96px);
      background-color: rgba(248, 250, 252, 0.56);
      backdrop-filter: blur(32px) saturate(140%);
      -webkit-backdrop-filter: blur(32px) saturate(140%);
      animation: hmLightboxFade 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
      overscroll-behavior: contain;
    }

    .hm-lb-close {
      position: fixed;
      top: 20px;
      right: clamp(14px, 3vw, 28px);
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 1px solid rgba(15, 23, 42, 0.1);
      background: rgba(255, 255, 255, 0.92);
      color: #1d1d1f;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 3;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .hm-lb-close:hover {
      background: #ffffff;
      transform: scale(1.06);
    }
    .hm-lb-close:focus-visible {
      outline: 2px solid #1d1d1f;
      outline-offset: 2px;
    }

    .hm-lb-figure {
      margin: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      max-width: 100%;
      max-height: 100%;
    }

    .hm-lb-img-frame {
      position: relative;
      width: min(720px, calc(100vw - 140px), calc(100dvh - 130px));
      aspect-ratio: 1;
      border-radius: 16px;
      overflow: hidden;
      background: transparent;
      box-shadow:
        0 28px 72px rgba(15, 23, 42, 0.22),
        0 0 0 1px rgba(15, 23, 42, 0.08);
      cursor: grab;
      touch-action: pan-y;
      user-select: none;
      transition: transform 0.22s cubic-bezier(0.2, 0, 0, 1);
    }
    .hm-lb-img-frame.is-dragging {
      cursor: grabbing;
      transition: none;
    }

    .hm-lb-img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
      animation: hmImageSwap 0.18s ease-out both;
    }

    .hm-lb-caption {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 18px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid rgba(15, 23, 42, 0.08);
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.1);
      font-size: 13px;
      color: #1d1d1f;
      font-variant-numeric: tabular-nums;
    }
    .hm-lb-caption__sep {
      color: rgba(15, 23, 42, 0.25);
    }
    .hm-lb-caption__verdict {
      font-family: "SF Mono", "Space Mono", monospace;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .hm-lb-caption__verdict.is-fake {
      color: #b91c1c;
    }
    .hm-lb-caption__verdict.is-real {
      color: #1D7A4C;
    }
    .hm-lb-caption__prob {
      font-family: "SF Mono", "Space Mono", monospace;
      font-weight: 500;
    }

    .hm-lb-nav {
      position: fixed;
      top: 50%;
      transform: translateY(-50%);
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 1px solid rgba(15, 23, 42, 0.1);
      background: rgba(255, 255, 255, 0.92);
      color: #1d1d1f;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 3;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .hm-lb-nav:hover {
      background: #ffffff;
      transform: translateY(-50%) scale(1.06);
    }
    .hm-lb-nav:focus-visible {
      outline: 2px solid #1d1d1f;
      outline-offset: 2px;
    }
    .hm-lb-nav--prev { left: clamp(12px, 3vw, 28px); }
    .hm-lb-nav--next { right: clamp(12px, 3vw, 28px); }

    /* ── Animations & Reduced Motion ── */
    @keyframes hmLightboxFade {
      from {
        opacity: 0;
        background-color: rgba(248, 250, 252, 0);
        backdrop-filter: blur(0px) saturate(100%);
        -webkit-backdrop-filter: blur(0px) saturate(100%);
      }
      to {
        opacity: 1;
        background-color: rgba(248, 250, 252, 0.56);
        backdrop-filter: blur(32px) saturate(140%);
        -webkit-backdrop-filter: blur(32px) saturate(140%);
      }
    }
    @keyframes hmImageSwap {
      from { opacity: 0.45; }
      to { opacity: 1; }
    }

    @media (max-width: 640px) {
      .hm-grid {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }
      .hm-lightbox {
        padding: 20px 14px;
      }
      .hm-lb-img-frame {
        width: min(92vw, calc(100dvh - 130px));
        border-radius: 12px;
      }
      .hm-lb-nav {
        width: 38px;
        height: 38px;
      }
      .hm-lb-nav--prev { left: 8px; }
      .hm-lb-nav--next { right: 8px; }
    }

    @media (prefers-reduced-motion: reduce) {
      .hm-lightbox,
      .hm-lb-img,
      .hm-cell,
      .hm-cell__img,
      .hm-lb-img-frame {
        animation: none !important;
        transition: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}
