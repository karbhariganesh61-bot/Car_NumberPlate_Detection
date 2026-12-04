import { useMemo, useState } from 'react';
import { Check, Copy, Download, Search, Trash2 } from 'lucide-react';
import { LedgerEntry } from '../types/anpr';

interface PlateLedgerViewProps {
  entries: LedgerEntry[];
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onNavigateWorkstation: () => void;
}

export function PlateLedgerView({
  entries,
  onDeleteEntry,
  onClearAll,
  onNavigateWorkstation,
}: PlateLedgerViewProps) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'samples' | 'image' | 'video' | 'webcam'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (sourceFilter !== 'all' && item.sourceMode !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.plateText.toLowerCase().includes(q) ||
        item.vehicleType.toLowerCase().includes(q) ||
        item.regionHint.toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [entries, query, sourceFilter]);

  const exportCsv = () => {
    const header = ['Timestamp', 'Plate', 'Raw OCR', 'Confidence %', 'Vehicle', 'Region', 'Style', 'Source', 'OCR Profile'];
    const rows = filtered.map((e) => [
      e.timestamp,
      e.plateText,
      e.rawOcr,
      String(Math.round(e.confidence)),
      `${e.vehicleColor} ${e.vehicleType}`,
      e.regionHint,
      e.plateStyle,
      e.sourceLabel,
      e.ocrProfile,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platevision_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const clean = filtered.map(({ cropThumbnailUrl: _thumb, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platevision_ledger_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyPlate = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Recognized Plate Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Session history of every vehicle plate captured, cropped, and transcribed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear Log
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plate number, vehicle, or region..."
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
          {(['all', 'samples', 'image', 'video', 'webcam'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSourceFilter(tab)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceFilter === tab
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'all' ? 'All Sources' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">No plates logged in this session yet</p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Run recognition on a sample vehicle, uploaded image, video clip, or webcam frame to populate the plate ledger.
          </p>
          <button
            type="button"
            onClick={onNavigateWorkstation}
            className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            Go to Live Recognition
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No detections match the current search or filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-2.5 font-semibold">Crop ROI</th>
                <th className="px-4 py-2.5 font-semibold">Plate Number</th>
                <th className="px-4 py-2.5 font-semibold">Vehicle</th>
                <th className="px-4 py-2.5 font-semibold">Region & Style</th>
                <th className="px-4 py-2.5 font-semibold">Source</th>
                <th className="px-4 py-2.5 font-semibold text-right">Confidence</th>
                <th className="px-4 py-2.5 font-semibold text-right">Captured</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-2">
                    {row.cropThumbnailUrl ? (
                      <img
                        src={row.cropThumbnailUrl}
                        alt={`Cropped ${row.plateText}`}
                        referrerPolicy="no-referrer"
                        className="h-7 w-20 rounded-xs border border-slate-200 bg-slate-950 object-contain"
                      />
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {row.plateText}
                  </td>
                  <td className="px-4 py-2 text-slate-700 whitespace-nowrap">
                    {row.vehicleColor} {row.vehicleType}
                  </td>
                  <td className="px-4 py-2 text-slate-600 whitespace-nowrap">
                    {row.regionHint} · {row.plateStyle}
                  </td>
                  <td className="px-4 py-2 text-slate-600 whitespace-nowrap">
                    {row.sourceLabel}
                  </td>
                  <td className="px-4 py-2 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                    {Math.round(row.confidence)}%
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                    {new Date(row.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => copyPlate(row.id, row.plateText)}
                        title="Copy plate number"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        {copiedId === row.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(row.id)}
                        title="Remove entry"
                        className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
