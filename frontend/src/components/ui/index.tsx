import clsx from 'clsx';

// ── Badge ────────────────────────────────────────────────────
type BadgeVariant = 'accent' | 'warn' | 'gold' | 'blue' | 'muted' | 'red';
const badgeStyles: Record<BadgeVariant, string> = {
  accent: 'text-accent bg-accent/10 border-accent/25',
  warn:   'text-warn  bg-warn/10  border-warn/25',
  gold:   'text-gold  bg-gold/10  border-gold/25',
  blue:   'text-blue-400 bg-blue-400/10 border-blue-400/25',
  muted:  'text-muted bg-white/5  border-white/10',
  red:    'text-red-400 bg-red-400/10 border-red-400/25',
};

export function Badge({ children, variant = 'muted', className }: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span className={clsx(
      'inline-flex items-center text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide',
      badgeStyles[variant], className
    )}>
      {children}
    </span>
  );
}

// ── KYC Status Badge ─────────────────────────────────────────
const kycVariantMap: Record<string, BadgeVariant> = {
  approved: 'accent', pending: 'gold', under_review: 'blue',
  edd_required: 'warn', rejected: 'red', expired: 'muted',
};
export function KYCBadge({ status }: { status: string }) {
  return <Badge variant={kycVariantMap[status] || 'muted'}>{status.replace(/_/g, ' ')}</Badge>;
}

// ── Risk Badge ───────────────────────────────────────────────
const riskVariantMap: Record<string, BadgeVariant> = {
  low: 'accent', medium: 'gold', high: 'warn', critical: 'red',
};
export function RiskBadge({ level }: { level: string }) {
  return <Badge variant={riskVariantMap[level] || 'muted'}>{level}</Badge>;
}

// ── Tier Badge ───────────────────────────────────────────────
export function TierBadge({ tier }: { tier: string }) {
  return <Badge variant="blue">{tier.replace('tier', 'Tier ')}</Badge>;
}

// ── Spinner ──────────────────────────────────────────────────
export function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sz = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-8 h-8' }[size];
  return (
    <div className={clsx('rounded-full border-2 border-border border-t-accent animate-spin', sz)} />
  );
}

// ── Page Header ──────────────────────────────────────────────
export function PageHeader({
  title, subtitle, children
}: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-5">
      <div>
        <h1 className="font-display font-black text-xl text-white">{title}</h1>
        {subtitle && <p className="text-muted text-xs mt-0.5">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

// ── Card ─────────────────────────────────────────────────────
export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={clsx('bg-panel border border-border rounded-xl', className)}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, children }: {
  title: string; subtitle?: string; children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-5 py-4 border-b border-border">
      <div>
        <h3 className="font-display font-bold text-white text-sm">{title}</h3>
        {subtitle && <p className="text-muted text-[10px] mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────
export function Modal({
  isOpen, onClose, title, subtitle, children, size = 'md'
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!isOpen) return null;
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className={clsx('relative bg-panel border border-border rounded-2xl w-full shadow-2xl', widths[size])}>
        <div className="flex items-start justify-between px-6 py-5 border-b border-border">
          <div>
            <h2 className="font-display font-bold text-white text-base">{title}</h2>
            {subtitle && <p className="text-muted text-xs mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-muted hover:text-white transition-colors ml-4 mt-0.5 text-lg leading-none">✕</button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ── Form Field ───────────────────────────────────────────────
export function Field({
  label, required, error, hint, children
}: {
  label: string; required?: boolean; error?: string; hint?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-[10px] font-display font-bold text-text-base uppercase tracking-wider mb-1.5">
        {label}{required && <span className="text-warn ml-1">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-muted text-[10px] mt-1">{hint}</p>}
      {error && <p className="text-warn text-[10px] mt-1">⚠ {error}</p>}
    </div>
  );
}

// ── Input ─────────────────────────────────────────────────────
export function Input(props: React.InputHTMLAttributes<HTMLInputElement> & { error?: boolean }) {
  const { error, className, ...rest } = props;
  return (
    <input
      {...rest}
      className={clsx(
        'w-full bg-ink border rounded-lg px-3 py-2.5 text-white text-sm placeholder-muted focus:outline-none transition-colors',
        error ? 'border-warn focus:border-warn' : 'border-border focus:border-accent focus:ring-1 focus:ring-accent/20',
        className
      )}
    />
  );
}

// ── Select ────────────────────────────────────────────────────
export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={clsx(
        'w-full bg-ink border border-border rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:border-accent transition-colors',
        props.className
      )}
    />
  );
}

// ── Textarea ──────────────────────────────────────────────────
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      rows={props.rows || 3}
      className={clsx(
        'w-full bg-ink border border-border rounded-lg px-3 py-2.5 text-white text-sm placeholder-muted focus:outline-none focus:border-accent transition-colors resize-none',
        props.className
      )}
    />
  );
}

// ── Button ────────────────────────────────────────────────────
type BtnVariant = 'primary' | 'ghost' | 'danger' | 'warn';
const btnStyles: Record<BtnVariant, string> = {
  primary: 'bg-accent hover:bg-accent-hover text-ink font-bold',
  ghost:   'bg-transparent border border-border hover:border-accent hover:text-accent text-text-base',
  danger:  'bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-400',
  warn:    'bg-warn/10 border border-warn/30 hover:bg-warn/20 text-warn',
};

export function Button({
  children, variant = 'primary', className, isLoading, ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant; isLoading?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || isLoading}
      className={clsx(
        'flex items-center gap-2 px-4 py-2 rounded-lg font-display text-xs transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed',
        btnStyles[variant], className
      )}
    >
      {isLoading && <Spinner size="sm" />}
      {children}
    </button>
  );
}

// ── Empty State ───────────────────────────────────────────────
export function EmptyState({ icon, title, description, action }: {
  icon?: string; title: string; description?: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {icon && <div className="text-5xl mb-4">{icon}</div>}
      <h3 className="font-display font-bold text-white text-sm mb-1">{title}</h3>
      {description && <p className="text-muted text-xs mb-4 max-w-xs">{description}</p>}
      {action}
    </div>
  );
}

// ── Step Indicator ────────────────────────────────────────────
export function StepIndicator({
  steps, current
}: { steps: string[]; current: number }) {
  return (
    <div className="flex items-center gap-0 mb-6">
      {steps.map((step, i) => (
        <div key={step} className="flex items-center flex-1 last:flex-none">
          <div className="flex items-center gap-2">
            <div className={clsx(
              'w-7 h-7 rounded-full flex items-center justify-center text-xs font-display font-black border-2 transition-all',
              i < current ? 'bg-accent border-accent text-ink' :
              i === current ? 'border-accent text-accent bg-transparent' :
              'border-border text-muted'
            )}>
              {i < current ? '✓' : i + 1}
            </div>
            <span className={clsx('text-[10px] font-display font-semibold uppercase tracking-wide hidden sm:block',
              i === current ? 'text-accent' : i < current ? 'text-text-base' : 'text-muted'
            )}>{step}</span>
          </div>
          {i < steps.length - 1 && (
            <div className={clsx('flex-1 h-px mx-2 transition-all', i < current ? 'bg-accent' : 'bg-border')} />
          )}
        </div>
      ))}
    </div>
  );
}
