'use client';

import React from 'react';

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
      {icon && <span className="avatech-page-header__icon" aria-hidden="true">{icon}</span>}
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
      <h2 id={headingId} className="avatech-section-heading__title">{title}</h2>
      {description && <p className="avatech-section-heading__description">{description}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
