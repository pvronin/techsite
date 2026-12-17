'use client';

import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'border border-transparent bg-slate-900 text-white hover:bg-blue-700',
  secondary:
    'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300',
  outline: 'border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50',
  ghost:
    'border border-transparent bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:border-red-300',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'min-h-10 rounded-xl px-3 py-2 text-xs',
  md: 'min-h-11 rounded-xl px-4 py-2.5 text-sm',
  lg: 'min-h-12 rounded-xl px-5 py-3 text-sm',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      leadingIcon,
      trailingIcon,
      type = 'button',
      className = '',
      children,
      ...props
    },
    ref
  ) => (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariants[variant]} ${buttonSizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
      {...props}
    >
      {leadingIcon && (
        <span className="shrink-0" aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      <span>{children}</span>
      {trailingIcon && (
        <span className="shrink-0" aria-hidden="true">
          {trailingIcon}
        </span>
      )}
    </button>
  )
);
Button.displayName = 'Button';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export const StatusBadge: React.FC<{
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}> = ({ children, tone = 'neutral', className = '' }) => {
  const tones: Record<BadgeTone, string> = {
    neutral: 'border-slate-200 bg-slate-100 text-slate-700',
    info: 'border-blue-200 bg-blue-50 text-blue-700',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    danger: 'border-red-200 bg-red-50 text-red-700',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-4 ${tones[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
};

export const Surface: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { padding?: 'none' | 'sm' | 'md' | 'lg' }
> = ({ padding = 'md', className = '', children, ...props }) => {
  const paddingClasses = {
    none: '',
    sm: 'p-3 sm:p-4',
    md: 'p-4 sm:p-5',
    lg: 'p-5 sm:p-7',
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white shadow-[var(--avatech-shadow-card)] ${paddingClasses[padding]} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
};

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  eyebrow,
  icon,
  actions,
  className = '',
}) => (
  <header className={`avatech-page-header ${className}`.trim()}>
    <div className="avatech-page-header__main">
      {icon && (
        <span className="avatech-page-header__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div className="min-w-0 space-y-1">
        {eyebrow && <p className="avatech-page-header__eyebrow">{eyebrow}</p>}
        <h1 className="avatech-page-header__title">{title}</h1>
        {description && <p className="avatech-page-header__description">{description}</p>}
      </div>
    </div>
    {actions && <div className="avatech-page-header__actions">{actions}</div>}
  </header>
);

export interface SectionHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  headingId?: string;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  action,
  headingId,
  className = '',
}) => (
  <div className={`avatech-section-heading ${className}`.trim()}>
    <div className="min-w-0">
      <h2 id={headingId} className="avatech-section-heading__title">
        {title}
      </h2>
      {description && <p className="avatech-section-heading__description">{description}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
