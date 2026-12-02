import React, { useState } from 'react';
import { Cell, Pie, PieChart, Tooltip } from 'recharts';
import { ChartPieSlice } from '@phosphor-icons/react';
import type { DashboardItemDistribution } from '../types/dashboard.types';

interface VaultDistributionChartProps {
  distribution: DashboardItemDistribution[];
  totalVaultItems: number;
}

export const VaultDistributionChart: React.FC<VaultDistributionChartProps> = ({
  distribution,
  totalVaultItems,
}) => {
  const [hoveredItem, setHoveredItem] = useState<{
    name: string;
    value: number;
    percentage: number;
    color: string;
  } | null>(null);

  const STITCH_COLORS = ['#7BD0FF', '#5AF0B3', '#FFCCAD', '#FFB4AB'];

  const chartData = distribution.map((item, idx) => ({
    name: item.name,
    value: item.count,
    percentage: item.percentage,
    color: STITCH_COLORS[idx % STITCH_COLORS.length] || item.color,
  }));

  return (
    <article className="h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-4">
      {/* Chart Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ChartPieSlice size={17} weight="duotone" className="text-secondary shrink-0" />
          <h2 className="font-display text-[15px] font-semibold text-fg-primary truncate">
            Asset Distribution
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-surface-container border border-default font-mono text-[11px] text-primary tabular-nums shrink-0">
          {totalVaultItems} Assets
        </span>
      </header>

      {/* Donut Chart Centered */}
      <div className="flex items-center justify-center py-1">
        <div className="relative w-[128px] h-[128px] aspect-square shrink-0 flex items-center justify-center">
          <PieChart width={128} height={128}>
            <Tooltip
              wrapperStyle={{ pointerEvents: 'none', zIndex: 30 }}
              offset={18}
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload as {
                    name: string;
                    value: number;
                    percentage: number;
                    color: string;
                  };
                  return (
                    <div className="rounded-md border border-default bg-surface-lowest px-2.5 py-1.5 shadow-card text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-fg-primary">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: data.color }}
                        />
                        <span>{data.name}</span>
                      </div>
                      <div className="font-mono text-[11px] text-fg-secondary mt-0.5 tabular-nums">
                        {data.value} items ({data.percentage}%)
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={40}
              outerRadius={56}
              paddingAngle={2}
              stroke="none"
              onMouseEnter={(_, index) => setHoveredItem(chartData[index] || null)}
              onMouseLeave={() => setHoveredItem(null)}
            >
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.color}
                  className="cursor-pointer transition-opacity hover:opacity-85"
                />
              ))}
            </Pie>
          </PieChart>

          {/* Center text inside donut */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {hoveredItem ? (
              <>
                <span
                  className="font-display text-xl font-semibold leading-none tabular-nums"
                  style={{ color: hoveredItem.color }}
                >
                  {hoveredItem.value}
                </span>
                <span className="text-[9px] font-semibold text-fg-secondary uppercase tracking-wider mt-0.5 truncate max-w-[68px]">
                  {hoveredItem.name}
                </span>
                <span className="text-[9px] font-mono text-fg-muted tabular-nums">
                  {hoveredItem.percentage}%
                </span>
              </>
            ) : (
              <>
                <span className="font-display text-2xl font-semibold text-fg-primary leading-none tabular-nums">
                  {totalVaultItems}
                </span>
                <span className="text-[10px] font-semibold text-fg-secondary uppercase tracking-wider mt-0.5">
                  ASSETS
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Compact 2-Column Metric Breakdown */}
      <div className="grid grid-cols-2 gap-2 w-full">
        {chartData.map((item) => (
          <div
            key={item.name}
            className="bg-surface-container border border-default rounded-md p-2 flex items-center justify-between gap-1.5"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-fg-secondary truncate text-xs">
                {item.name}
              </span>
            </div>
            <span className="font-mono text-[11px] text-fg-primary tabular-nums shrink-0">
              {item.value} ({item.percentage}%)
            </span>
          </div>
        ))}
      </div>

      <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2">
        <span className="font-mono text-[11px] text-fg-secondary">AES-GCM-256 · Client-side D1</span>
        <span className="text-[11px] font-semibold text-primary">Zero-Knowledge</span>
      </footer>
    </article>
  );
};
