/**
 * FrameChart.jsx
 * Recharts bar chart — P(fake) per frame.
 * Bars coloured crimson if prediction=FAKE, emerald if REAL.
 * Clicking a bar opens that frame's Grad-CAM heatmap in full size.
 */

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, Cell, ResponsiveContainer
} from 'recharts';

const FAKE_COLOR = '#D14343';
const REAL_COLOR = '#1D7A4C';

function CustomTooltip({ active, payload, clickable }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const isFake = d.prediction === 'FAKE';
  return (
    <div className="fc-tooltip">
      <p className="fc-tooltip__title">Frame {d.frame_index + 1}</p>
      <p className="fc-tooltip__row">
        <span>P(fake)</span>
        <span
          style={{ color: isFake ? FAKE_COLOR : REAL_COLOR, fontWeight: 600 }}
          className="font-mono"
        >
          {(d.fake_prob * 100).toFixed(1)}%
        </span>
      </p>
      <p className="fc-tooltip__row">
        <span>Prediction</span>
        <span style={{ color: isFake ? FAKE_COLOR : REAL_COLOR, fontWeight: 600 }}>
          {d.prediction}
        </span>
      </p>
      {clickable && (
        <p className="fc-tooltip__hint">Click bar to inspect heatmap</p>
      )}
    </div>
  );
}

export function FrameChart({ frames, threshold = 0.5, onSelectFrame }) {
  const data = frames.map((f) => ({ ...f }));
  const clickable = typeof onSelectFrame === 'function';

  return (
    <div className="fc-card">
      <div className="fc-header">
        <div>
          <h3 className="fc-title">Per-Frame Fake Probability</h3>
          <p className="fc-sub">
            {frames.length} evenly-spaced frames. Bars above the{' '}
            {(threshold * 100).toFixed(0)}% threshold are flagged FAKE
            {clickable ? ' — click any bar to inspect its heatmap.' : '.'}
          </p>
        </div>
      </div>

      <div className="fc-inner">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart
            data={data}
            margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(15,23,42,0.08)"
              vertical={false}
            />
            <XAxis
              dataKey="frame_index"
              tick={{ fill: '#4b5563', fontSize: 11, fontFamily: 'SF Mono, Space Mono, monospace' }}
              tickFormatter={(v) => `F${v + 1}`}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 1]}
              tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
              tick={{ fill: '#4b5563', fontSize: 11, fontFamily: 'SF Mono, Space Mono, monospace' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={<CustomTooltip clickable={clickable} />}
              cursor={{ fill: 'rgba(15,23,42,0.04)' }}
            />
            <ReferenceLine
              y={threshold}
              stroke="rgba(217,119,6,0.85)"
              strokeDasharray="5 4"
              strokeWidth={1.5}
              label={{
                value: `${(threshold * 100).toFixed(0)}% threshold`,
                position: 'insideTopRight',
                fill: '#b45309',
                fontSize: 11,
                fontFamily: 'SF Mono, Space Mono, monospace',
              }}
            />
            <Bar
              dataKey="fake_prob"
              radius={[3, 3, 0, 0]}
              maxBarSize={32}
              onClick={(entry) => {
                const idx = entry?.payload?.frame_index ?? entry?.frame_index;
                if (clickable && idx != null) {
                  onSelectFrame(idx);
                }
              }}
              style={{ cursor: clickable ? 'pointer' : 'default' }}
            >
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.prediction === 'FAKE' ? FAKE_COLOR : REAL_COLOR}
                  fillOpacity={0.86}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="fc-legend">
        <span className="fc-legend__item fc-legend__item--fake">FAKE frame</span>
        <span className="fc-legend__item fc-legend__item--real">REAL frame</span>
        <span className="fc-legend__item fc-legend__item--thresh">Decision threshold</span>
      </div>
    </div>
  );
}

/* ---- Scoped Styles --------------------------------------------------- */
const STYLE_ID = 'fc-frame-chart-styles';
if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .fc-card {
      background: #ffffff;
      border: 1px solid rgba(0, 0, 0, 0.08);
      border-radius: 16px;
      padding: 24px 28px 22px;
      margin-bottom: 32px;
    }
    .fc-inner { margin-top: 20px; }

    .fc-tooltip {
      background: rgba(255, 255, 255, 0.98);
      border: 1px solid rgba(0, 0, 0, 0.08);
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 13px;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.1);
    }
    .fc-tooltip__title {
      font-family: "SF Mono", "Space Mono", monospace;
      font-size: 11px;
      color: #6e6e73;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .fc-tooltip__row {
      display: flex;
      justify-content: space-between;
      gap: 20px;
      color: #1d1d1f;
      font-variant-numeric: tabular-nums;
    }
    .fc-tooltip__hint {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid rgba(0, 0, 0, 0.06);
      font-size: 11px;
      color: #6e6e73;
    }

    .fc-legend {
      display: flex;
      gap: 16px;
      margin-top: 14px;
      flex-wrap: wrap;
    }
    .fc-legend__item {
      font-size: 12px;
      display: flex;
      align-items: center;
      gap: 6px;
      color: #6e6e73;
    }
    .fc-legend__item::before {
      content: '';
      width: 9px;
      height: 9px;
      border-radius: 2px;
      display: inline-block;
    }
    .fc-legend__item--fake::before   { background: #D14343; }
    .fc-legend__item--real::before   { background: #1D7A4C; }
    .fc-legend__item--thresh::before { background: #d97706; }

    .fc-title {
      font-size: 12px;
      font-weight: 500;
      color: #1d1d1f;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      font-family: "SF Mono", "Space Mono", monospace;
      margin: 0;
    }
    .fc-sub {
      font-size: 13.5px;
      font-weight: 300;
      color: #6e6e73;
      margin-top: 6px;
      line-height: 1.5;
    }
  `;
  document.head.appendChild(style);
}
