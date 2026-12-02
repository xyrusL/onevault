import React, { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, Tooltip } from 'recharts';
import { Pulse, CalendarBlank } from '@phosphor-icons/react';
import { ApiPeriodFilterModal, MONTH_NAMES } from './ApiPeriodFilterModal';
import type { DashboardApiHealthStats, ApiStatusDistribution } from '../../types/dashboard.types';

interface ApiStatusPieChartProps {
  apiHealth?: DashboardApiHealthStats;
}

export const ApiStatusPieChart: React.FC<ApiStatusPieChartProps> = ({
  apiHealth,
}) => {
  // Period filter state: default is Present (Live & Fresh baseline)
  const [filterPeriod, setFilterPeriod] = useState<{
    isHistorical: boolean;
    month: string;
    year: string;
  }>({
    isHistorical: false,
    month: '10',
    year: '2026',
  });

  const [isDateFilterModalOpen, setIsDateFilterModalOpen] = useState(false);
  const [hoveredStatus, setHoveredStatus] = useState<ApiStatusDistribution | null>(null);

  // Present Baseline vs. Historical Archived Distribution
  const data: ApiStatusDistribution[] = useMemo(() => {
    if (filterPeriod.isHistorical) {
      return [
        { name: '200 OK', count: 8640, percentage: 99.4, color: '#5AF0B3' },
        { name: '4xx Warn', count: 42, percentage: 0.5, color: '#FFCCAD' },
        { name: '5xx Err', count: 12, percentage: 0.1, color: '#FFB4AB' },
      ];
    }

    const base = apiHealth?.distribution || [
      { name: '200 OK', count: 985, percentage: 99.3, color: '#5AF0B3' },
      { name: '4xx Warn', count: 7, percentage: 0.7, color: '#FFCCAD' },
      { name: '5xx Err', count: 0, percentage: 0.0, color: '#FFB4AB' },
    ];
    return base.map((item) => ({
      ...item,
      color: item.name.includes('200')
        ? '#5AF0B3'
        : item.name.includes('4')
        ? '#FFCCAD'
        : '#FFB4AB',
    }));
  }, [filterPeriod.isHistorical, apiHealth]);

  const uptimePct = filterPeriod.isHistorical ? 99.4 : (apiHealth?.uptimePercentage ?? 100);
  const avgLatency = filterPeriod.isHistorical ? 38 : (apiHealth?.averageLatencyMs ?? 22);
  const isHealthy = !filterPeriod.isHistorical && (apiHealth?.overallStatus === 'operational' || uptimePct >= 99.0);

  const handleResetToLive = () => {
    setFilterPeriod({
      isHistorical: false,
      month: '10',
      year: '2026',
    });
  };

  return (
    <article className="h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-4">
      <ApiPeriodFilterModal
        isOpen={isDateFilterModalOpen}
        onClose={() => setIsDateFilterModalOpen(false)}
        title="Request Distribution Period Filter"
        subtitle="Inspect live request stream or audit previous monthly distribution records"
        streamType="distribution"
        isHistorical={filterPeriod.isHistorical}
        initialMonth={filterPeriod.month}
        initialYear={filterPeriod.year}
        onApply={(mode, month, year) => {
          setFilterPeriod({
            isHistorical: mode === 'archive',
            month,
            year,
          });
        }}
        onResetToLive={handleResetToLive}
      />

      {/* Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Pulse size={17} weight="duotone" className="text-primary shrink-0" />
          <h2 className="font-display text-[15px] font-semibold text-fg-primary truncate">
            API Health &amp; Requests
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setIsDateFilterModalOpen(true)}
          title="Filter request distribution by Month & Year"
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border text-[11px] font-semibold transition-colors duration-100 cursor-pointer whitespace-nowrap shrink-0 ${
            filterPeriod.isHistorical
              ? 'bg-on-tertiary border-tertiary text-tertiary'
              : 'bg-surface-container border-default text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          <CalendarBlank
            size={12}
            weight={filterPeriod.isHistorical ? 'fill' : 'bold'}
          />
          <span>
            {filterPeriod.isHistorical
              ? `${MONTH_NAMES[filterPeriod.month] || filterPeriod.month} ${filterPeriod.year}`
              : '24h'}
          </span>
        </button>
      </header>

      {filterPeriod.isHistorical && (
        <div className="flex items-center justify-between text-[11px] font-mono px-2.5 py-1 rounded-sm bg-surface-container border border-default">
          <span className="inline-flex items-center gap-1.5 text-tertiary">
            <CalendarBlank size={12} weight="fill" />
            <span>Archive: {MONTH_NAMES[filterPeriod.month] || filterPeriod.month} {filterPeriod.year}</span>
          </span>
          <button
            type="button"
            onClick={handleResetToLive}
            className="text-[10px] text-fg-secondary hover:text-fg-primary underline cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}

      {/* Donut Chart Centered */}
      <div className="flex items-center justify-center py-1">
        <div className="relative w-[128px] h-[128px] aspect-square shrink-0 flex items-center justify-center">
          <PieChart width={128} height={128}>
            <Tooltip
              wrapperStyle={{ pointerEvents: 'none', zIndex: 30 }}
              offset={18}
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const item = payload[0].payload as ApiStatusDistribution;
                  return (
                    <div className="rounded-md border border-default bg-surface-lowest px-2.5 py-1.5 shadow-card text-xs font-mono">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold text-fg-primary">
                          {item.name}:
                        </span>
                        <span className="text-fg-secondary tabular-nums">
                          {item.percentage}% ({item.count})
                        </span>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Pie
              data={data}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={40}
              outerRadius={56}
              paddingAngle={2}
              stroke="none"
              onMouseEnter={(_, index) => setHoveredStatus(data[index] || null)}
              onMouseLeave={() => setHoveredStatus(null)}
            >
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.color}
                  className="cursor-pointer transition-opacity hover:opacity-85"
                />
              ))}
            </Pie>
          </PieChart>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
            {hoveredStatus ? (
              <>
                <span
                  className="font-display text-xl font-semibold leading-none tabular-nums"
                  style={{ color: hoveredStatus.color }}
                >
                  {hoveredStatus.count}
                </span>
                <span
                  className="text-[9px] font-semibold uppercase tracking-wider mt-0.5 truncate max-w-[70px]"
                  style={{ color: hoveredStatus.color }}
                >
                  {hoveredStatus.name}
                </span>
              </>
            ) : (
              <>
                <span className={`font-display text-2xl font-semibold leading-none tabular-nums ${isHealthy ? 'text-primary' : 'text-tertiary'}`}>
                  {uptimePct}%
                </span>
                <span className="text-[10px] font-semibold text-fg-secondary uppercase tracking-wider mt-0.5">
                  UPTIME
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3-Column Metric Breakdown */}
      <div className="grid grid-cols-3 gap-2 w-full">
        {data.map((row) => {
          const is200 = row.name.includes('200');
          const is4xx = row.name.includes('4');
          return (
            <div
              key={row.name}
              className="bg-surface-container border border-default rounded-md p-2 flex flex-col gap-0.5"
            >
              <span
                className={`text-[11px] font-semibold ${
                  is200 ? 'text-primary' : is4xx ? 'text-tertiary' : 'text-error'
                }`}
              >
                {is200 ? '200 OK' : is4xx ? '4xx Warn' : '5xx Err'}
              </span>
              <span className="font-mono text-[11px] text-fg-primary tabular-nums">
                {row.count.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>

      <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2">
        <span className="font-mono text-[11px] text-fg-secondary tabular-nums">
          SLA 99.9% · Avg {avgLatency}ms
        </span>
        <span className="text-[11px] font-semibold text-primary">Anycast Edge</span>
      </footer>
    </article>
  );
};
