import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface PlateCardRenderProps {
  plateText: string;
  plateStyle: string;
  regionHint: string;
}

export function PlateCardRender({ plateText, plateStyle, regionHint }: PlateCardRenderProps) {
  const [copied, setCopied] = useState(false);

  const normalizedStyle = plateStyle.toLowerCase();
  const isCommercialYellow = normalizedStyle.includes('yellow') || normalizedStyle.includes('commercial');
  const isElectricGreen = normalizedStyle.includes('green') || normalizedStyle.includes('ev');

  const plateSurfaceClass = isCommercialYellow
    ? 'bg-amber-300 border-amber-900/40 text-slate-950'
    : isElectricGreen
    ? 'bg-emerald-700 border-emerald-950 text-white'
    : 'bg-white border-slate-900 text-slate-950';

  const bandClass = isCommercialYellow
    ? 'bg-amber-400 border-r border-amber-900/30 text-slate-900'
    : isElectricGreen
    ? 'bg-emerald-800 border-r border-emerald-950 text-emerald-100'
    : 'bg-blue-700 border-r border-slate-900/20 text-white';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plateText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const countryCode = regionHint.split('·')[0]?.trim().slice(0, 3).toUpperCase() || 'REG';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div
        className={`inline-flex items-stretch overflow-hidden rounded-md border-2 shadow-xs ${plateSurfaceClass}`}
        aria-label={`Recognized plate ${plateText}`}
      >
        <div className={`flex flex-col items-center justify-center px-2.5 py-1.5 text-[10px] font-semibold tracking-wider ${bandClass}`}>
          <span className="font-mono leading-none">{countryCode}</span>
        </div>
        <div className="flex items-center px-4 py-2">
          <span className="font-mono text-2xl font-bold tracking-[0.14em] tabular-nums sm:text-[26px]">
            {plateText}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 text-slate-500" />
            <span>Copy Plate</span>
          </>
        )}
      </button>
    </div>
  );
}
