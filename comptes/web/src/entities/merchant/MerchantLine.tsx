import type { CategoryId, LogoChoice } from '@toolbox/comptes-core';
import type { ReactNode } from 'react';
import { MerchantLogo } from './MerchantLogo';

interface Props {
  name: ReactNode;
  category: CategoryId;
  domain?: string;
  logo?: LogoChoice;
  subtitle?: ReactNode;
  right?: ReactNode;
  size?: number;
  onLogoClick?: () => void;
}

export function MerchantLine({ name, category, domain, logo, subtitle, right, size = 32, onLogoClick }: Props) {
  const img = <MerchantLogo category={category} domain={domain} logo={logo} size={size} />;
  return (
    <div className="flex min-w-0 items-center gap-3">
      {onLogoClick ? (
        <button className="cursor-pointer rounded-xl transition hover:ring-2 hover:ring-violet-400" onClick={onLogoClick}>
          {img}
        </button>
      ) : (
        img
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{name}</div>
        {subtitle && <div className="truncate text-xs text-slate-500">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}
