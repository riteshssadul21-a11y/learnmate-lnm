import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-5 text-[#242522]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type BadgeVariant =
  | 'default'
  | 'terracotta'
  | 'ochre'
  | 'sage'
  | 'outline'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan';

const badgeStyles: Record<BadgeVariant, string> = {
  default: 'bg-[#EFEBE1] text-[#242522] border border-[#DED9CD]',
  terracotta: 'bg-[#D65A3A]/10 text-[#A83E23] border border-[#D65A3A]/30',
  ochre: 'bg-[#E6B653]/20 text-[#7A5915] border border-[#E6B653]/45',
  sage: 'bg-[#71866A]/15 text-[#495C43] border border-[#71866A]/35',
  outline: 'bg-transparent text-[#77766F] border border-[#DED9CD]',
  indigo: 'bg-[#EFEBE1] text-[#242522] border border-[#DED9CD]',
  emerald: 'bg-[#71866A]/15 text-[#495C43] border border-[#71866A]/35',
  amber: 'bg-[#E6B653]/20 text-[#7A5915] border border-[#E6B653]/45',
  rose: 'bg-[#D65A3A]/10 text-[#A83E23] border border-[#D65A3A]/30',
  cyan: 'bg-[#EFEBE1] text-[#242522] border border-[#DED9CD]',
};

export function Badge({
  variant = 'default',
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide',
        badgeStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-[#D65A3A] text-white hover:bg-[#BF4D30] disabled:opacity-50',
  secondary: 'bg-[#EFEBE1] text-[#242522] border border-[#DED9CD] hover:bg-[#E6E0D3] disabled:opacity-50',
  outline: 'border border-[#DED9CD] bg-[#FDFCF9] text-[#242522] hover:bg-[#EFEBE1] disabled:opacity-50',
  ghost: 'bg-transparent text-[#77766F] hover:bg-[#EFEBE1] hover:text-[#242522] disabled:opacity-50',
  danger: 'bg-[#A83E23] text-white hover:bg-[#8E321B] disabled:opacity-50',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm' ? 'px-3 py-1.5 text-xs' : size === 'lg' ? 'px-5 py-2.5 text-sm' : 'px-4 py-2 text-sm';

  return (
    <button
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed',
        sizeClass,
        buttonStyles[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function ProgressBar({
  value,
  colorClass = 'bg-[#71866A]',
  className,
}: {
  value: number;
  colorClass?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-[#EFEBE1] border border-[#DED9CD]', className)}>
      <div
        className={cn('h-full rounded-full transition-all duration-300', colorClass)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
