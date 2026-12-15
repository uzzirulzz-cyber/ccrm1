import React, { useMemo, useState } from 'react';
import type { DeviceNode, RevenuePoint } from '../types';

interface AreaChartProps {
  data: number[];
  color?: string;
  gradientId?: string;
  height?: number;
  labels?: string[];
  formatValue?: (v: number) => string;
  showGrid?: boolean;
}

export const InteractiveAreaChart: React.FC<AreaChartProps> = ({
  data,
  color = '#10b981',
  gradientId = 'pbAreaGrad',
  height = 128,
  labels,
  formatValue = (v) => `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
  showGrid = true,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 460;

  const { linePath, areaPath, pts } = useMemo(() => {
    if (!data.length) return { linePath: '', areaPath: '', pts: [] as Array<{ x: number; y: number; v: number }> };
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const padX = 8;
    const padTop = 12;
    const padBottom = 10;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const points = data.map((v, idx) => {
      const x = padX + (data.length === 1 ? usableW / 2 : (idx / (data.length - 1)) * usableW);
      const y = padTop + usableH - ((v - min) / span) * usableH;
      return { x, y, v };
    });

    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`;
    return { linePath: line, areaPath: area, pts: points };
  }, [data, height]);

  const activePoint = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.46" />
            <stop offset="68%" stopColor={color} stopOpacity="0.12" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {showGrid &&
          [0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={0}
              x2={width}
              y1={height * f}
              y2={height * f}
              stroke="rgba(148, 163, 184, 0.1)"
              strokeDasharray="3 4"
            />
          ))}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {activePoint && (
          <>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={4}
              y2={height}
              stroke="rgba(226, 232, 240, 0.28)"
              strokeDasharray="3 3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r={5}
              fill={color}
              stroke="#050a18"
              strokeWidth={2}
            />
          </>
        )}

        {pts.map((p, idx) => (
          <rect
            key={idx}
            x={Math.max(0, p.x - width / Math.max(1, pts.length * 2))}
            y={0}
            width={width / Math.max(1, pts.length)}
            height={height}
            fill="transparent"
            className="cursor-crosshair"
            onMouseEnter={() => setHoverIdx(idx)}
          />
        ))}
      </svg>

      {activePoint && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-lg border border-sky-400/30 bg-[#081229]/95 px-2.5 py-1 text-xs shadow-lg backdrop-blur-md"
          style={{
            left: `${Math.min(78, Math.max(4, (activePoint.x / width) * 100 - 8))}%`,
          }}
        >
          {labels?.[hoverIdx] && <div className="text-[10px] text-slate-400">{labels[hoverIdx]}</div>}
          <div className="font-mono-num font-semibold text-white">{formatValue(activePoint.v)}</div>
        </div>
      )}
    </div>
  );
};

export const MiniSparkline: React.FC<{
  data: number[];
  color?: string;
  height?: number;
  showDots?: boolean;
}> = ({ data, color = '#38bdf8', height = 34, showDots = false }) => {
  if (!data || data.length === 0) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-lg border border-dashed border-sky-400/15 text-[10px] text-slate-500"
        style={{ height }}
      >
        No live series points yet
      </div>
    );
  }
  const width = 200;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => ({
    x: 4 + (i / Math.max(1, data.length - 1)) * (width - 8),
    y: 4 + (height - 8) - ((v - min) / span) * (height - 8),
  }));
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${d} L ${pts[pts.length - 1]?.x.toFixed(1) || width} ${height} L ${pts[0]?.x.toFixed(1) || 0} ${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }}>
      <defs>
        <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${color.replace('#', '')})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {showDots &&
        pts.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={i === pts.length - 1 ? 3.2 : 2.1}
            fill={i === pts.length - 1 ? '#67e8f9' : color}
          />
        ))}
    </svg>
  );
};

export const RevenueComparisonChart: React.FC<{
  points: RevenuePoint[];
  height?: number;
}> = ({ points, height = 230 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!points || points.length === 0) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-xl border border-dashed border-sky-400/15 text-xs text-slate-400"
        style={{ height }}
      >
        No verified revenue ledger periods recorded yet.
      </div>
    );
  }
  const width = 680;
  const padL = 16;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxRev = Math.max(...points.map((p) => p.revenue), 1);

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="revBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.32" />
          </linearGradient>
          <linearGradient id="expBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1={padL}
            x2={width - padR}
            y1={padT + innerH * (1 - f)}
            y2={padT + innerH * (1 - f)}
            stroke="rgba(148, 163, 184, 0.1)"
            strokeDasharray="4 4"
          />
        ))}

        {points.map((pt, idx) => {
          const slotW = innerW / Math.max(1, points.length);
          const groupX = padL + idx * slotW + slotW * 0.18;
          const barW = Math.min(28, slotW * 0.28);
          const revH = (pt.revenue / maxRev) * innerH;
          const expH = (pt.expenses / maxRev) * innerH;

          return (
            <g
              key={pt.label}
              onMouseEnter={() => setHoverIdx(idx)}
              className="cursor-pointer"
            >
              <rect
                x={groupX}
                y={padT + innerH - revH}
                width={barW}
                height={revH}
                rx={5}
                fill="url(#revBarGrad)"
                opacity={hoverIdx === null || hoverIdx === idx ? 1 : 0.55}
              />
              <rect
                x={groupX + barW + 6}
                y={padT + innerH - expH}
                width={barW}
                height={expH}
                rx={5}
                fill="url(#expBarGrad)"
                opacity={hoverIdx === null || hoverIdx === idx ? 1 : 0.55}
              />
              <text
                x={groupX + barW + 2}
                y={height - 8}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && points[hoverIdx] && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-400/20 bg-[#071128]/90 px-3 py-2 text-xs">
          <span className="font-semibold text-sky-300">{points[hoverIdx].label} Snapshot</span>
          <div className="flex items-center gap-4 font-mono-num">
            <span className="text-emerald-400">
              Revenue: ${points[hoverIdx].revenue.toLocaleString()}
            </span>
            <span className="text-violet-300">
              Ops Cost: ${points[hoverIdx].expenses.toLocaleString()}
            </span>
            <span className="text-sky-300">
              Leads: {points[hoverIdx].leads.toLocaleString()}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

// Dot-matrix continent mask (60 cols x 22 rows) resembling world silhouette
const WORLD_ROWS = [
  '.....111111........111..........1111111111111111............',
  '....11111111......11111.......11111111111111111111..........',
  '...1111111111.....1111.......11111111111111111111111........',
  '..111111111111..............1111111111111111111111111.......',
  '...1111111111..............11111111111111111111111111.......',
  '....11111111..............11111111111111111111111111........',
  '.....111111...............111111111111111111111111..........',
  '......1111.................1111111111111111111111...........',
  '.......111.......111......1111111111111111111111............',
  '........1111....111111...111111111111111111111..............',
  '.........1111111111111...1111111111111111111................',
  '..........1111111111111...1111111111111111..................',
  '..........111111111111....11111111111111....................',
  '...........1111111111......11111111111......................',
  '...........11111111.........11111111........................',
  '............111111...........111111............1111.........',
  '............11111.............1111............1111111.......',
  '.............111...............................1111111......',
  '.............11................................1111111......',
  '................................................11111.......',
];

export const WorldActivityMap: React.FC<{
  devices: DeviceNode[];
  compact?: boolean;
  onSelectDevice?: (device: DeviceNode) => void;
}> = ({ devices, compact = false, onSelectDevice }) => {
  const [hovered, setHovered] = useState<DeviceNode | null>(null);
  const cols = 60;
  const rows = WORLD_ROWS.length;
  const vbW = 480;
  const vbH = compact ? 156 : 210;
  const cellW = vbW / cols;
  const cellH = vbH / rows;

  const statusColor = (status: DeviceNode['status']) => {
    if (status === 'online') return '#22c55e';
    if (status === 'warning') return '#f59e0b';
    return '#ef4444';
  };

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${vbW} ${vbH}`} className="w-full select-none">
        {WORLD_ROWS.map((rowStr, y) =>
          rowStr.split('').map((ch, x) =>
            ch === '1' ? (
              <circle
                key={`${x}-${y}`}
                cx={x * cellW + cellW / 2}
                cy={y * cellH + cellH / 2}
                r={compact ? 1.85 : 2.25}
                fill="rgba(56, 189, 248, 0.34)"
              />
            ) : null
          )
        )}

        {devices.map((dev) => {
          const cx = Math.min(cols - 1, Math.max(0, dev.gridX)) * cellW + cellW / 2;
          const cy = Math.min(rows - 1, Math.max(0, dev.gridY)) * cellH + cellH / 2;
          const fill = statusColor(dev.status);
          return (
            <g
              key={dev.id}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(dev)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectDevice?.(dev)}
            >
              <circle cx={cx} cy={cy} r={compact ? 8 : 10} fill={fill} opacity={0.18} />
              <circle
                cx={cx}
                cy={cy}
                r={compact ? 3.6 : 4.4}
                fill={fill}
                stroke="#050a18"
                strokeWidth={1.3}
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="pointer-events-none absolute bottom-1 left-1 z-10 rounded-lg border border-sky-400/30 bg-[#071127]/95 px-2.5 py-1.5 text-[11px] shadow-xl backdrop-blur-md">
          <div className="font-semibold text-white">
            {hovered.name} <span className="font-mono-num text-sky-400">({hovered.id})</span>
          </div>
          <div className="font-mono-num text-slate-300">
            Status: <span className="capitalize">{hovered.status}</span> ·{' '}
            {hovered.status === 'offline' ? 'Standby' : `${hovered.latencyMs}ms · Load ${hovered.loadPct}%`}
          </div>
        </div>
      )}
    </div>
  );
};
