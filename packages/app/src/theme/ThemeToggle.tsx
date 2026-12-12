import { BRAND_THEMES, type BrandTheme } from '@a2i/contracts';
import { useBrand } from '../context/BrandThemeContext.js';

const labels: Record<BrandTheme, string> = { default: 'Default', holiday: 'Holiday', summer: 'Summer' };

/**
 * App chrome, outside the A2UI tree, so it works whichever catalog variant
 * the server sends.
 */
export function ThemeToggle() {
  const { brand, source, setBrand, scheme } = useBrand();
  return (
    <div className="cp-toolbar" role="group" aria-label="Brand theme">
      {BRAND_THEMES.map((t) => (
        <button
          key={t}
          type="button"
          className={`cp-chip${t === brand ? ' cp-chip-on' : ''}`}
          aria-pressed={t === brand}
          onClick={() => setBrand(t)}
        >
          {labels[t]}
        </button>
      ))}
      <span className="cp-toolbar-note">
        {source === 'server' ? 'set by server' : source === 'user' ? 'your choice' : 'default'} · {scheme}
      </span>
    </div>
  );
}
