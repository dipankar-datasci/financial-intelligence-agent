"use client";

const COMPANIES = [
  { ticker: "AAPL", name: "Apple" },
  { ticker: "MSFT", name: "Microsoft" },
  { ticker: "GOOGL", name: "Alphabet" },
  { ticker: "AMZN", name: "Amazon" },
  { ticker: "META", name: "Meta" },
];

interface CompanySelectProps {
  value: string | null;
  onChange: (ticker: string | null) => void;
  disabled?: boolean;
}

export default function CompanySelect({
  value,
  onChange,
  disabled = false,
}: CompanySelectProps) {
  return (
    <div className="space-y-1">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Company scope
      </h2>

      <button
        type="button"
        disabled={disabled}
        aria-pressed={value === null}
        onClick={() => onChange(null)}
        className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
          value === null
            ? "bg-accent font-semibold text-white"
            : "text-slate-300 hover:bg-sidebar-surface"
        } disabled:opacity-50`}
      >
        All companies
      </button>

      {COMPANIES.map((company) => (
        <button
          key={company.ticker}
          type="button"
          disabled={disabled}
          aria-label={`${company.ticker} ${company.name}`}
          aria-pressed={value === company.ticker}
          onClick={() => onChange(company.ticker)}
          className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors ${
            value === company.ticker
              ? "bg-accent text-white"
              : "text-slate-300 hover:bg-sidebar-surface"
          } disabled:opacity-50`}
        >
          <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-white/10 text-xs font-bold">
            {company.ticker}
          </span>

          <span className="text-sm font-medium">
            {company.name}
          </span>
        </button>
      ))}
    </div>
  );
}