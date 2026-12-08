import React, { useState } from 'react';
import { formatCompactINR, formatDateIN, formatINR } from '../utils/format';

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
  dotClass: string;
  subLabel?: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
  strokeWidth?: number;
  activeKey?: string | null;
  onSelectSegment?: (key: string) => void;
  formatValue?: (val: number) => string;
}

/**
 * Responsive SVG donut chart with hover highlighting and interactive segment selection.
 */
export const DonutChart: React.FC<DonutChartProps> = ({
  segments,
  centerValue,
  centerLabel,
  size = 176,
  strokeWidth = 22,
  activeKey = null,
  onSelectSegment,
  formatValue = (v) => String(v),
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = segments.reduce((s, item) => s + Math.max(0, item.value), 0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const highlightedKey = hoveredKey ?? activeKey;
  const hoveredItem = segments.find((s) => s.key === highlightedKey);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            segments.map((seg) => {
              const val = Math.max(0, seg.value);
              if (val === 0) return null;
              const fraction = val / total;
              const dashLength = fraction * circumference;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += dashLength;
              const isHighlighted = highlightedKey === seg.key;
              const isDimmed = highlightedKey !== null && !isHighlighted;

              return (
                <circle
                  key={seg.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHighlighted ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${Math.max(0, dashLength - 1.5)} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-200 cursor-pointer"
                  style={{ opacity: isDimmed ? 0.35 : 1 }}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => onSelectSegment?.(seg.key)}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
          <span className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
            {hoveredItem ? formatValue(hoveredItem.value) : centerValue}
          </span>
          <span className="text-[11px] font-medium text-slate-500 leading-tight mt-0.5 line-clamp-2">
            {hoveredItem ? hoveredItem.label : centerLabel}
          </span>
        </div>
      </div>

      <div className="w-full space-y-1.5 min-w-0">
        {segments.map((seg) => {
          const pct = total > 0 ? (seg.value / total) * 100 : 0;
          const isSelected = activeKey === seg.key;
          return (
            <button
              key={seg.key}
              type="button"
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onClick={() => onSelectSegment?.(seg.key)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                isSelected
                  ? 'bg-orange-50 ring-1 ring-orange-300'
                  : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                <span className="text-xs font-medium text-slate-700 truncate">{seg.label}</span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs font-bold text-slate-900">{formatValue(seg.value)}</span>
                <span className="text-[11px] text-slate-400 ml-1">({pct.toFixed(0)}%)</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface SchemeBarDatum {
  scheme: string;
  workPlanCount: number;
  totalProjects: number;
  completedProjects: number;
  completionRatio: number;
  estimatedCost: number;
  sanctionedBudget: number;
  runningCost: number;
}

interface SchemeComparisonChartProps {
  rows: SchemeBarDatum[];
  mode: 'projects' | 'financials';
  selectedScheme: string;
  onSelectScheme: (scheme: string) => void;
}

/**
 * Dual-mode scheme analytics bar chart comparing project counts/completion or financial figures.
 */
export const SchemeComparisonChart: React.FC<SchemeComparisonChartProps> = ({
  rows,
  mode,
  selectedScheme,
  onSelectScheme,
}) => {
  if (rows.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        No scheme data available for the active filters.
      </div>
    );
  }

  const maxProjects = Math.max(
    1,
    ...rows.map((r) => Math.max(r.totalProjects, r.workPlanCount))
  );
  const maxFinancial = Math.max(
    1,
    ...rows.map((r) => Math.max(r.estimatedCost, r.sanctionedBudget, r.runningCost))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pb-1 border-b border-slate-100">
        {mode === 'projects' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" /> Work Plan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-orange-500" /> Total Projects
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Completed
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-400" /> Estimated Cost
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" /> Sanctioned Budget
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-orange-500" /> Running Cost
            </span>
          </>
        )}
      </div>

      <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
        {rows.map((row) => {
          const isSelected = selectedScheme === row.scheme;
          return (
            <button
              key={row.scheme}
              type="button"
              onClick={() => onSelectScheme(isSelected ? 'ALL' : row.scheme)}
              className={`w-full text-left rounded-xl p-2.5 border transition-colors ${
                isSelected
                  ? 'border-orange-400 bg-orange-50/50'
                  : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-bold text-slate-800 truncate">{row.scheme}</span>
                {mode === 'projects' ? (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                    {row.completionRatio.toFixed(0)}% Done ({row.completedProjects}/{row.totalProjects})
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                    Est: {formatCompactINR(row.estimatedCost)} • Run: {formatCompactINR(row.runningCost)}
                  </span>
                )}
              </div>

              {mode === 'projects' ? (
                <div className="space-y-1">
                  <BarLine
                    label="Plan"
                    valueText={String(row.workPlanCount)}
                    pct={(row.workPlanCount / maxProjects) * 100}
                    barClass="bg-slate-300"
                  />
                  <BarLine
                    label="Projects"
                    valueText={String(row.totalProjects)}
                    pct={(row.totalProjects / maxProjects) * 100}
                    barClass="bg-orange-500"
                  />
                  <BarLine
                    label="Done"
                    valueText={String(row.completedProjects)}
                    pct={(row.completedProjects / maxProjects) * 100}
                    barClass="bg-emerald-500"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <BarLine
                    label="Est."
                    valueText={formatCompactINR(row.estimatedCost)}
                    pct={(row.estimatedCost / maxFinancial) * 100}
                    barClass="bg-indigo-400"
                  />
                  <BarLine
                    label="Budget"
                    valueText={formatCompactINR(row.sanctionedBudget)}
                    pct={(row.sanctionedBudget / maxFinancial) * 100}
                    barClass="bg-sky-500"
                  />
                  <BarLine
                    label="Spent"
                    valueText={formatCompactINR(row.runningCost)}
                    pct={(row.runningCost / maxFinancial) * 100}
                    barClass="bg-orange-500"
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface BarLineProps {
  label: string;
  valueText: string;
  pct: number;
  barClass: string;
}

const BarLine: React.FC<BarLineProps> = ({ label, valueText, pct, barClass }) => (
  <div className="flex items-center gap-2">
    <span className="w-12 text-[10px] font-medium text-slate-500 shrink-0">{label}</span>
    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-300 ${barClass}`}
        style={{ width: `${Math.min(100, Math.max(pct > 0 ? 3 : 0, pct))}%` }}
      />
    </div>
    <span className="w-14 text-right text-[11px] font-semibold text-slate-700 shrink-0">
      {valueText}
    </span>
  </div>
);

export interface DailySpendPoint {
  date: string;
  laborCost: number;
  nonLaborCost: number;
  totalDayCost: number;
  workersPresent: number;
}

/**
 * Vertical stacked column chart showing recent day-wise labor and material/other costs.
 */
export const DailySpendChart: React.FC<{ points: DailySpendPoint[] }> = ({ points }) => {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  if (points.length === 0) {
    return (
      <p className="text-xs text-slate-400 py-8 text-center">
        No daily cost entries matching the active filters yet.
      </p>
    );
  }

  const ordered = [...points].reverse();
  const maxDayCost = Math.max(1, ...ordered.map((p) => p.totalDayCost));
  const activePoint = ordered.find((p) => p.date === hoveredDate) ?? ordered[ordered.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
        <div>
          <p className="text-[11px] font-semibold text-slate-500">
            {formatDateIN(activePoint.date)} • {activePoint.workersPresent} worker(s)
          </p>
          <p className="text-sm font-extrabold text-slate-900">{formatINR(activePoint.totalDayCost)}</p>
        </div>
        <div className="text-right text-[11px] space-y-0.5">
          <p className="text-orange-700 font-semibold">
            Labor: {formatINR(activePoint.laborCost)}
          </p>
          <p className="text-sky-700 font-semibold">
            Mat/Other: {formatINR(activePoint.nonLaborCost)}
          </p>
        </div>
      </div>

      <div className="flex items-end gap-1.5 h-32 pt-2 px-1 border-b border-slate-200">
        {ordered.map((pt) => {
          const totalPct = (pt.totalDayCost / maxDayCost) * 100;
          const laborPct = pt.totalDayCost > 0 ? (pt.laborCost / pt.totalDayCost) * 100 : 0;
          const nonLaborPct = 100 - laborPct;
          const isActive = activePoint.date === pt.date;

          return (
            <button
              key={pt.date}
              type="button"
              onMouseEnter={() => setHoveredDate(pt.date)}
              onClick={() => setHoveredDate(pt.date)}
              title={`${formatDateIN(pt.date)}: ${formatINR(pt.totalDayCost)}`}
              className="flex-1 h-full flex flex-col justify-end items-center group"
            >
              <div
                className={`w-full max-w-[28px] rounded-t-md overflow-hidden flex flex-col justify-end transition-all ${
                  isActive ? 'ring-2 ring-orange-400' : 'opacity-85 group-hover:opacity-100'
                }`}
                style={{ height: `${Math.max(6, totalPct)}%` }}
              >
                <div className="w-full bg-sky-500" style={{ height: `${nonLaborPct}%` }} />
                <div className="w-full bg-orange-500" style={{ height: `${laborPct}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
        <span>{formatDateIN(ordered[0].date)}</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-orange-500" /> Labor
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-sky-500" /> Material/Other
          </span>
        </div>
        <span>{formatDateIN(ordered[ordered.length - 1].date)}</span>
      </div>
    </div>
  );
};
