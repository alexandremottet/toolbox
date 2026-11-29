import type { CategoryId, LogoChoice, LogoProvider } from '@toolbox/comptes-core';
import { memo, useState } from 'react';
import { useCategories } from '../category/categories';
import { countRender } from '../../shared/lib/renderCount';
import { useLogoProvider } from './logoContext';

const FAVICON_URL: Record<Exclude<LogoProvider, 'off'>, (domain: string) => string> = {
  google: (d) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128`,
  duckduckgo: (d) => `https://icons.duckduckgo.com/ip3/${d}.ico`,
};

interface Props {
  category: CategoryId;
  domain?: string;
  logo?: LogoChoice;
  size?: number;
}

/** Picked logo, else domain favicon, else category icon. */
export const MerchantLogo = memo(function MerchantLogo({ category, domain, logo, size = 36 }: Props) {
  countRender('MerchantLogo');
  const provider = useLogoProvider();
  const cat = useCategories().get(category);
  const src = logo?.value ?? (domain && provider !== 'off' ? FAVICON_URL[provider](domain) : undefined);
  const [failed, setFailed] = useState<string | null>(null);
  const showImg = src && failed !== src;
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/70 bg-white shadow-sm dark:border-white/10"
      style={{ width: size, height: size, background: showImg ? undefined : `${cat.color}22` }}
    >
      {showImg ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={logo ? 'h-[86%] w-[86%] object-contain' : 'h-[70%] w-[70%] object-contain'}
          onError={() => setFailed(src)}
          onLoad={(e) => !logo && provider === 'google' && e.currentTarget.naturalWidth <= 16 && setFailed(src)}
        />
      ) : (
        <cat.Icon style={{ color: cat.color, width: size * 0.5, height: size * 0.5 }} />
      )}
    </span>
  );
});
