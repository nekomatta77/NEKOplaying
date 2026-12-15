import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type ArcadeButtonVariant =
  | 'violet'
  | 'emerald'
  | 'amber'
  | 'cyan'
  | 'slate'
  | 'danger';

export type ArcadeButtonSize = 'sm' | 'md' | 'lg';

interface ArcadeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ArcadeButtonVariant;
  size?: ArcadeButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ArcadeButtonVariant, string> = {
  violet:
    'bg-violet-600 hover:bg-violet-500 text-white border-b-violet-800 shadow-[0_6px_20px_-4px_rgba(124,58,237,0.55)]',
  emerald:
    'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-b-emerald-700 shadow-[0_6px_20px_-4px_rgba(16,185,129,0.5)]',
  amber:
    'bg-amber-400 hover:bg-amber-300 text-slate-950 border-b-amber-600 shadow-[0_6px_20px_-4px_rgba(245,158,11,0.45)]',
  cyan:
    'bg-cyan-500 hover:bg-cyan-400 text-slate-950 border-b-cyan-700 shadow-[0_6px_20px_-4px_rgba(6,182,212,0.45)]',
  slate:
    'bg-[#1E263B] hover:bg-[#27314B] text-slate-100 border-b-[#0D1220] border border-white/10',
  danger:
    'bg-rose-600 hover:bg-rose-500 text-white border-b-rose-800 shadow-[0_6px_20px_-4px_rgba(225,29,72,0.45)]',
};

const SIZE_CLASSES: Record<ArcadeButtonSize, string> = {
  sm: 'px-3.5 py-2 text-xs rounded-xl gap-1.5',
  md: 'px-5 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-6 py-3.5 text-base rounded-2xl gap-2.5',
};

export function ArcadeButton({
  variant = 'violet',
  size = 'md',
  loading = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  ...rest
}: ArcadeButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center font-bold tracking-wide select-none whitespace-nowrap',
        'border-b-4 transition-all duration-100 cursor-pointer',
        'active:border-b-0 active:translate-y-1',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:active:border-b-4',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}