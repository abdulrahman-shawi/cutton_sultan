// components/common/DateRangeFilter.tsx — فلترة مشتركة بالنطاق الزمني (من/إلى تاريخ)
'use client';

import { useState } from 'react';
import { Calendar, X } from 'lucide-react';

type DatePreset = 'all' | 'today' | 'thisMonth' | 'lastMonth' | 'custom';

const PRESETS: { key: DatePreset; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'today', label: 'اليوم' },
  { key: 'thisMonth', label: 'هذا الشهر' },
  { key: 'lastMonth', label: 'الشهر الماضي' },
  { key: 'custom', label: 'مخصص' },
];

interface DateRangeFilterProps {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  withPresets?: boolean;
}

export function inDateRange(createdAt: number, from: string, to: string): boolean {
  if (from) {
    const start = new Date(`${from}T00:00:00`).getTime();
    if (createdAt < start) return false;
  }
  if (to) {
    const end = new Date(`${to}T23:59:59.999`).getTime();
    if (createdAt > end) return false;
  }
  return true;
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function presetRange(preset: 'today' | 'thisMonth' | 'lastMonth'): [string, string] {
  const now = new Date();
  if (preset === 'today') {
    const today = toDateInputValue(now);
    return [today, today];
  }
  if (preset === 'thisMonth') {
    return [
      toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1)),
      toDateInputValue(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    ];
  }
  return [
    toDateInputValue(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 0)),
  ];
}

export default function DateRangeFilter({ from, to, onChange, withPresets = false }: DateRangeFilterProps) {
  const [preset, setPreset] = useState<DatePreset>(from || to ? 'custom' : 'all');
  const hasValue = from !== '' || to !== '';

  const applyPreset = (key: DatePreset) => {
    setPreset(key);
    if (key === 'all') {
      onChange('', '');
    } else if (key !== 'custom') {
      const [nextFrom, nextTo] = presetRange(key);
      onChange(nextFrom, nextTo);
    }
  };

  const handleFromChange = (value: string) => {
    if (withPresets) setPreset('custom');
    onChange(value, to);
  };

  const handleToChange = (value: string) => {
    if (withPresets) setPreset('custom');
    onChange(from, value);
  };

  const handleClear = () => {
    if (withPresets) setPreset('all');
    onChange('', '');
  };

  const customInputs = (
    <>
      <div>
        <label htmlFor={`date-from-${from}-${to}`} className="block text-xs text-slate-400 mb-1">من تاريخ</label>
        <input
          id={`date-from-${from}-${to}`}
          type="date"
          value={from}
          onChange={(event) => handleFromChange(event.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
      </div>
      <div>
        <label htmlFor={`date-to-${from}-${to}`} className="block text-xs text-slate-400 mb-1">إلى تاريخ</label>
        <input
          id={`date-to-${from}-${to}`}
          type="date"
          value={to}
          onChange={(event) => handleToChange(event.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
      </div>
      {hasValue && (
        <button
          type="button"
          onClick={handleClear}
          title="مسح فلتر التاريخ"
          className="flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-500 border border-slate-200 rounded-xl hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors bg-white"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          مسح
        </button>
      )}
    </>
  );

  if (withPresets) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => applyPreset(option.key)}
              className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
                preset === option.key
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-2">
            {customInputs}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      {customInputs}
      <span className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 pb-2.5">
        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
        فلترة بالفترة
      </span>
    </div>
  );
}
