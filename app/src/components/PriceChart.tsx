// app/src/components/PriceChart.tsx

'use client';

import React, { useEffect, useRef } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ChartOptions,
  ChartData,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { PricePoint } from '../types';
import { PRICE_CHART_INTERVALS, PriceChartInterval } from '../lib/constants';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface PriceChartProps {
  priceHistory: PricePoint[];
  interval: PriceChartInterval;
  onIntervalChange: (interval: PriceChartInterval) => void;
  isLoading?: boolean;
}

function formatTimestamp(ts: number, interval: PriceChartInterval): string {
  const date = new Date(ts * 1000);
  switch (interval) {
    case '1H':
    case '6H':
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    case '1D':
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    case '7D':
    case '30D':
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    default:
      return date.toISOString();
  }
}

export function PriceChart({
  priceHistory,
  interval,
  onIntervalChange,
  isLoading = false,
}: PriceChartProps) {
  const labels = priceHistory.map((p) => formatTimestamp(p.timestamp, interval));
  const yesPrices = priceHistory.map((p) => p.yesPrice);
  const noPrices = priceHistory.map((p) => p.noPrice);

  const data: ChartData<'line'> = {
    labels,
    datasets: [
      {
        label: 'YES',
        data: yesPrices,
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34, 197, 94, 0.08)',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: true,
        tension: 0.4,
      },
      {
        label: 'NO',
        data: noPrices,
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        align: 'end',
        labels: {
          color: '#94a3b8',
          boxWidth: 12,
          boxHeight: 2,
          padding: 16,
          font: { size: 12 },
        },
      },
      tooltip: {
        backgroundColor: '#1e293b',
        borderColor: '#334155',
        borderWidth: 1,
        titleColor: '#94a3b8',
        bodyColor: '#e2e8f0',
        padding: 12,
        callbacks: {
          label: (context) => {
            return `${context.dataset.label}: ${context.parsed.y.toFixed(1)}¢`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { color: 'rgba(51, 65, 85, 0.5)', drawTicks: false },
        ticks: {
          color: '#64748b',
          maxTicksLimit: 8,
          font: { size: 11 },
        },
        border: { display: false },
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: 'rgba(51, 65, 85, 0.5)', drawTicks: false },
        ticks: {
          color: '#64748b',
          font: { size: 11 },
          callback: (value) => `${value}¢`,
          stepSize: 20,
        },
        border: { display: false },
      },
    },
  };

  return (
    <div className="bg-slate-800/40 border border-slate-700 rounded-2xl p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-white font-semibold text-sm">Price History</h3>
        {/* Interval Selector */}
        <div className="flex bg-slate-700/50 rounded-lg p-0.5 gap-0.5">
          {PRICE_CHART_INTERVALS.map((iv) => (
            <button
              key={iv}
              onClick={() => onIntervalChange(iv)}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all ${
                interval === iv
                  ? 'bg-slate-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {iv}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div className="h-48 relative">
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-slate-500 text-sm animate-pulse">Loading chart...</div>
          </div>
        ) : priceHistory.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-slate-500 text-sm">No price data available</div>
          </div>
        ) : (
          <Line data={data} options={options} />
        )}
      </div>
    </div>
  );
}
