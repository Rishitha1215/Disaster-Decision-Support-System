import type { ReactNode } from 'react';

export const DSSAP_COLORS = {
  forest: '#173D35',
  forestHover: '#112F29',
  charcoal: '#202A28',
  ivory: '#F7F7F2',
  neutral: '#ECEEE9',
  border: '#D9DFD8',
  slate: '#64716D',
  amber: '#C58A37',
  orange: '#C86A2B',
  critical: '#B84A42',
  teal: '#31877D',
  lowGreen: '#2D6A4F',
} as const;

export function MetricCard({
  label,
  value,
  subtext,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  subtext?: ReactNode;
  tone?: 'default' | 'forest' | 'teal' | 'amber' | 'critical';
}) {
  const valueTone = {
    default: 'text-[#202A28]',
    forest: 'text-[#173D35]',
    teal: 'text-[#31877D]',
    amber: 'text-[#A66F20]',
    critical: 'text-[#B84A42]',
  }[tone];

  return (
    <div className="rounded-md border border-[#D9DFD8] bg-white p-5">
      <p className="text-xs font-medium text-[#64716D]">{label}</p>
      <p className={`font-mono-tabular mt-2 text-2xl font-semibold ${valueTone}`}>{value}</p>
      {subtext && <p className="mt-1.5 text-xs text-[#64716D]">{subtext}</p>}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  noPadding = false,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  noPadding?: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-md border border-[#D9DFD8] bg-white">
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEEE9] px-5 py-3.5">
          <div className="min-w-0">
            {title && <h3 className="text-base font-semibold text-[#202A28]">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-[#64716D]">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

export function RiskText({ level }: { level: string }) {
  const map: Record<string, string> = {
    Critical: 'text-[#B84A42] font-semibold',
    Immediate: 'text-[#B84A42] font-semibold',
    High: 'text-[#C86A2B] font-semibold',
    Moderate: 'text-[#A66F20] font-medium',
    Low: 'text-[#2D6A4F] font-medium',
    Monitor: 'text-[#2D6A4F] font-medium',
  };
  return <span className={map[level] ?? 'text-[#64716D] font-medium'}>{level}</span>;
}

export function StatusLabel({ status }: { status: string }) {
  const map: Record<string, string> = {
    Operational: 'text-[#2D6A4F] font-medium',
    'Safe Corridor': 'text-[#31877D] font-medium',
    'All Vehicles': 'text-[#2D6A4F] font-medium',
    Feasible: 'text-[#2D6A4F] font-semibold',
    Waterlogged: 'text-[#A66F20] font-medium',
    Restricted: 'text-[#A66F20] font-medium',
    Limited: 'text-[#A66F20] font-medium',
    'Caution / Restricted': 'text-[#A66F20] font-medium',
    'Heavy Vehicles Only': 'text-[#A66F20] font-medium',
    Damaged: 'text-[#C86A2B] font-semibold',
    Maintenance: 'text-[#C86A2B] font-semibold',
    Blocked: 'text-[#B84A42] font-semibold',
    'Unsafe / Blocked': 'text-[#B84A42] font-semibold',
    Submerged: 'text-[#B84A42] font-semibold',
    'Constraint Alert': 'text-[#B84A42] font-semibold',
  };
  return <span className={map[status] ?? 'text-[#64716D] font-medium'}>{status}</span>;
}

export function LoadingState({ label = 'Loading DSSAP operational data...' }: { label?: string }) {
  return (
    <div className="rounded-md border border-[#D9DFD8] bg-white p-8">
      <div className="flex items-center gap-3 text-sm text-[#64716D]">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D9DFD8] border-t-[#173D35]" />
        <span>{label}</span>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="h-20 rounded bg-[#ECEEE9]" />
        ))}
      </div>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-md border border-[#E5B8B4] bg-[#FDF4F3] p-6 text-sm text-[#8F342E]">
      <p className="font-semibold">Data Retrieval Error</p>
      <p className="mt-1">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded bg-[#B84A42] px-4 py-2 text-xs font-medium text-white hover:bg-[#9C3B34]"
        >
          Retry Request
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-md border border-[#D9DFD8] bg-[#F7F7F2] px-6 py-10 text-center">
      <p className="text-sm font-semibold text-[#202A28]">{title}</p>
      <p className="mt-1 text-xs text-[#64716D]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded bg-[#173D35] px-4 py-2 text-xs font-medium text-white hover:bg-[#112F29]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
