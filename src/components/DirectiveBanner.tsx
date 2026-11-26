import { Scale } from 'lucide-react';
import { MINISTERIAL_DIRECTIVES } from '../utils/auditRules';

export function DirectiveBanner() {
  const directive = MINISTERIAL_DIRECTIVES['DIR-MEM-2024-118'];

  return (
    <section
      aria-label="المرجعية الوزارية الملزمة"
      className="no-print rounded-xl border border-amber-500/35 bg-[#1e293b] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Scale className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 font-semibold">
              <span>{directive.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-amber-400">
                {directive.code}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-200">
              «{directive.summaryQuote}»
            </p>
          </div>
        </div>
        <div className="shrink-0 text-xs text-slate-400 md:text-left">
          {directive.authority}
        </div>
      </div>
    </section>
  );
}
