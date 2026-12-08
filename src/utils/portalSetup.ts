import type { PortalSetupSettings, PortalThemeId } from '../types';

export interface PortalThemePreset {
  id: PortalThemeId;
  name: string;
  swatch: string;
  shades: Record<string, string>;
  pageBg: string;
}

export const PORTAL_THEMES: PortalThemePreset[] = [
  {
    id: 'saffron',
    name: '1. Saffron Panchayat (Default)',
    swatch: '#ea580c',
    pageBg: '#f8fafc',
    shades: {
      '50': '#fff7ed',
      '100': '#ffedd5',
      '200': '#fed7aa',
      '300': '#fdba74',
      '400': '#fb923c',
      '500': '#f97316',
      '600': '#ea580c',
      '700': '#c2410c',
      '800': '#9a3412',
      '900': '#7c2d12',
      '950': '#431407',
    },
  },
  {
    id: 'emerald',
    name: '2. Panchayat Emerald Green',
    swatch: '#059669',
    pageBg: '#f4fbf7',
    shades: {
      '50': '#ecfdf5',
      '100': '#d1fae5',
      '200': '#a7f3d0',
      '300': '#6ee7b7',
      '400': '#34d399',
      '500': '#10b981',
      '600': '#059669',
      '700': '#047857',
      '800': '#065f46',
      '900': '#064e3b',
      '950': '#022c22',
    },
  },
  {
    id: 'ocean',
    name: '3. Ocean Blue',
    swatch: '#2563eb',
    pageBg: '#f5f8ff',
    shades: {
      '50': '#eff6ff',
      '100': '#dbeafe',
      '200': '#bfdbfe',
      '300': '#93c5fd',
      '400': '#60a5fa',
      '500': '#3b82f6',
      '600': '#2563eb',
      '700': '#1d4ed8',
      '800': '#1e40af',
      '900': '#1e3a8a',
      '950': '#172554',
    },
  },
  {
    id: 'indigo',
    name: '4. Royal Indigo',
    swatch: '#4f46e5',
    pageBg: '#f6f7ff',
    shades: {
      '50': '#eef2ff',
      '100': '#e0e7ff',
      '200': '#c7d2fe',
      '300': '#a5b4fc',
      '400': '#818cf8',
      '500': '#6366f1',
      '600': '#4f46e5',
      '700': '#4338ca',
      '800': '#3730a3',
      '900': '#312e81',
      '950': '#1e1b4b',
    },
  },
  {
    id: 'teal',
    name: '5. Himalayan Teal',
    swatch: '#0d9488',
    pageBg: '#f4fbfa',
    shades: {
      '50': '#f0fdfa',
      '100': '#ccfbf1',
      '200': '#99f6e4',
      '300': '#5eead4',
      '400': '#2dd4bf',
      '500': '#14b8a6',
      '600': '#0d9488',
      '700': '#0f766e',
      '800': '#115e59',
      '900': '#134e4a',
      '950': '#042f2e',
    },
  },
  {
    id: 'crimson',
    name: '6. Crimson Rose',
    swatch: '#e11d48',
    pageBg: '#fff6f8',
    shades: {
      '50': '#fff1f2',
      '100': '#ffe4e6',
      '200': '#fecdd3',
      '300': '#fda4af',
      '400': '#fb7185',
      '500': '#f43f5e',
      '600': '#e11d48',
      '700': '#be123c',
      '800': '#9f1239',
      '900': '#881337',
      '950': '#4c0519',
    },
  },
  {
    id: 'amber',
    name: '7. Warm Amber Gold',
    swatch: '#d97706',
    pageBg: '#fffcf5',
    shades: {
      '50': '#fffbeb',
      '100': '#fef3c7',
      '200': '#fde68a',
      '300': '#fcd34d',
      '400': '#fbbf24',
      '500': '#f59e0b',
      '600': '#d97706',
      '700': '#b45309',
      '800': '#92400e',
      '900': '#78350f',
      '950': '#451a03',
    },
  },
  {
    id: 'violet',
    name: '8. Plum Violet',
    swatch: '#7c3aed',
    pageBg: '#faf7ff',
    shades: {
      '50': '#f5f3ff',
      '100': '#ede9fe',
      '200': '#ddd6fe',
      '300': '#c4b5fd',
      '400': '#a78bfa',
      '500': '#8b5cf6',
      '600': '#7c3aed',
      '700': '#6d28d9',
      '800': '#5b21b6',
      '900': '#4c1d95',
      '950': '#2e1065',
    },
  },
  {
    id: 'slate',
    name: '9. Classic Graphite Navy',
    swatch: '#334155',
    pageBg: '#f8fafc',
    shades: {
      '50': '#f8fafc',
      '100': '#f1f5f9',
      '200': '#e2e8f0',
      '300': '#cbd5e1',
      '400': '#94a3b8',
      '500': '#64748b',
      '600': '#334155',
      '700': '#1e293b',
      '800': '#0f172a',
      '900': '#0f172a',
      '950': '#020617',
    },
  },
  {
    id: 'forest',
    name: '10. Deep Pine Cyan',
    swatch: '#0e7490',
    pageBg: '#f3fafc',
    shades: {
      '50': '#ecfeff',
      '100': '#cffafe',
      '200': '#a5f3fc',
      '300': '#67e8f9',
      '400': '#22d3ee',
      '500': '#06b6d4',
      '600': '#0891b2',
      '700': '#0e7490',
      '800': '#155e75',
      '900': '#164e63',
      '950': '#083344',
    },
  },
];

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface PortalBackgroundPreset {
  id: string;
  name: string;
  previewCss: string;
  imageUrl?: string;
}

export const PORTAL_BACKGROUNDS: PortalBackgroundPreset[] = [
  {
    id: 'none',
    name: 'None (Solid Theme)',
    previewCss: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
  },
  {
    id: 'gmail-sunset',
    name: 'Gmail Sunset Hills',
    previewCss: 'linear-gradient(135deg, #d97757 0%, #c0566f 55%, #f6d5c4 100%)',
    imageUrl: svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#b85b4c"/>
          <stop offset="45%" stop-color="#d88274"/>
          <stop offset="100%" stop-color="#f7dfd4"/>
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#sky)"/>
      <circle cx="1060" cy="240" r="140" fill="#fde9dc" opacity="0.55"/>
      <path d="M0,620 Q340,510 690,610 T1440,560 L1440,900 L0,900 Z" fill="#d99696" opacity="0.55"/>
      <path d="M0,710 Q420,610 880,695 T1440,655 L1440,900 L0,900 Z" fill="#b4637a" opacity="0.55"/>
      <path d="M0,790 Q520,730 1020,795 T1440,765 L1440,900 L0,900 Z" fill="#6f3658" opacity="0.6"/>
    </svg>`),
  },
  {
    id: 'gmail-twilight',
    name: 'Himalayan Dusk (Gmail)',
    previewCss: 'linear-gradient(135deg, #4338ca 0%, #7c3aed 55%, #e9d5ff 100%)',
    imageUrl: svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#312e81"/>
          <stop offset="55%" stop-color="#6d28d9"/>
          <stop offset="100%" stop-color="#ddd6fe"/>
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#sky)"/>
      <path d="M0,640 L260,520 L540,610 L860,480 L1180,600 L1440,510 L1440,900 L0,900 Z" fill="#8b5cf6" opacity="0.35"/>
      <path d="M0,730 Q360,640 760,720 T1440,670 L1440,900 L0,900 Z" fill="#4c1d95" opacity="0.55"/>
      <path d="M0,810 Q500,760 980,820 T1440,785 L1440,900 L0,900 Z" fill="#2e1065" opacity="0.65"/>
    </svg>`),
  },
  {
    id: 'gmail-meadow',
    name: 'Garhwal Green Valley',
    previewCss: 'linear-gradient(135deg, #065f46 0%, #10b981 55%, #d1fae5 100%)',
    imageUrl: svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#065f46"/>
          <stop offset="50%" stop-color="#059669"/>
          <stop offset="100%" stop-color="#d1fae5"/>
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#sky)"/>
      <path d="M0,620 Q360,530 740,620 T1440,580 L1440,900 L0,900 Z" fill="#34d399" opacity="0.35"/>
      <path d="M0,715 Q480,635 940,720 T1440,675 L1440,900 L0,900 Z" fill="#047857" opacity="0.55"/>
      <path d="M0,805 Q540,760 1050,815 T1440,780 L1440,900 L0,900 Z" fill="#064e3b" opacity="0.65"/>
    </svg>`),
  },
  {
    id: 'gmail-ocean',
    name: 'Calm Ocean Horizon',
    previewCss: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 55%, #dbeafe 100%)',
    imageUrl: svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1e40af"/>
          <stop offset="50%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#dbeafe"/>
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#sky)"/>
      <path d="M0,640 Q420,570 840,640 T1440,600 L1440,900 L0,900 Z" fill="#60a5fa" opacity="0.35"/>
      <path d="M0,740 Q380,680 860,745 T1440,705 L1440,900 L0,900 Z" fill="#1d4ed8" opacity="0.5"/>
    </svg>`),
  },
  {
    id: 'gmail-sunrise',
    name: 'Warm Saffron Dawn',
    previewCss: 'linear-gradient(135deg, #c2410c 0%, #f59e0b 55%, #fef3c7 100%)',
    imageUrl: svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#9a3412"/>
          <stop offset="48%" stop-color="#ea580c"/>
          <stop offset="100%" stop-color="#fef3c7"/>
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#sky)"/>
      <circle cx="1120" cy="210" r="130" fill="#fef3c7" opacity="0.5"/>
      <path d="M0,650 Q380,560 760,640 T1440,590 L1440,900 L0,900 Z" fill="#fb923c" opacity="0.4"/>
      <path d="M0,750 Q480,690 980,760 T1440,720 L1440,900 L0,900 Z" fill="#9a3412" opacity="0.55"/>
    </svg>`),
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [234, 88, 12];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const toHex = (n: number) =>
    Math.min(255, Math.max(0, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  const r = a[0] + (b[0] - a[0]) * t;
  const g = a[1] + (b[1] - a[1]) * t;
  const bl = a[2] + (b[2] - a[2]) * t;
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

export function generatePaletteFromHex(hex: string): {
  shades: Record<string, string>;
  pageBg: string;
} {
  const base = hexToRgb(hex);
  const white: [number, number, number] = [255, 255, 255];
  const dark: [number, number, number] = [15, 23, 42];
  return {
    pageBg: mixRgb(base, white, 0.96),
    shades: {
      '50': mixRgb(base, white, 0.92),
      '100': mixRgb(base, white, 0.84),
      '200': mixRgb(base, white, 0.68),
      '300': mixRgb(base, white, 0.48),
      '400': mixRgb(base, white, 0.25),
      '500': mixRgb(base, white, 0.1),
      '600': `#${hex.replace('#', '').padEnd(6, '0').slice(0, 6)}`,
      '700': mixRgb(base, dark, 0.18),
      '800': mixRgb(base, dark, 0.34),
      '900': mixRgb(base, dark, 0.5),
      '950': mixRgb(base, dark, 0.7),
    },
  };
}

export function resolveBackgroundUrl(setup: PortalSetupSettings): string | undefined {
  if (setup.backgroundId === 'custom' && setup.backgroundCustomUrl) {
    return setup.backgroundCustomUrl;
  }
  const preset = PORTAL_BACKGROUNDS.find((b) => b.id === setup.backgroundId);
  return preset?.imageUrl;
}

export const DEFAULT_PORTAL_SETUP: PortalSetupSettings = {
  logoDataUrl: '',
  faviconDataUrl: '',
  logoSize: 36,
  menuIconSize: 16,
  fontSize: 14,
  themeId: 'saffron',
  customThemeColor: '#ea580c',
  backgroundId: 'none',
  backgroundCustomUrl: '',
};

const SETUP_LOCAL_KEY = 'digigram_portal_setup_v1';

export function normalizePortalSetup(raw?: Partial<PortalSetupSettings>): PortalSetupSettings {
  const validTheme =
    raw?.themeId === 'custom' || PORTAL_THEMES.some((t) => t.id === raw?.themeId)
      ? (raw?.themeId as PortalThemeId)
      : DEFAULT_PORTAL_SETUP.themeId;

  const clamp = (val: unknown, min: number, max: number, def: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.min(max, Math.max(min, Math.round(val)))
      : def;

  const rawColor = typeof raw?.customThemeColor === 'string' ? raw.customThemeColor : '';
  const customThemeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor)
    ? rawColor
    : DEFAULT_PORTAL_SETUP.customThemeColor;

  return {
    logoDataUrl: typeof raw?.logoDataUrl === 'string' ? raw.logoDataUrl : '',
    faviconDataUrl: typeof raw?.faviconDataUrl === 'string' ? raw.faviconDataUrl : '',
    logoSize: clamp(raw?.logoSize, 24, 64, DEFAULT_PORTAL_SETUP.logoSize),
    menuIconSize: clamp(raw?.menuIconSize, 13, 26, DEFAULT_PORTAL_SETUP.menuIconSize),
    fontSize: clamp(raw?.fontSize, 11, 18, DEFAULT_PORTAL_SETUP.fontSize),
    themeId: validTheme,
    customThemeColor,
    backgroundId: typeof raw?.backgroundId === 'string' ? raw.backgroundId : 'none',
    backgroundCustomUrl:
      typeof raw?.backgroundCustomUrl === 'string' ? raw.backgroundCustomUrl : '',
  };
}

export function loadLocalPortalSetup(): PortalSetupSettings {
  try {
    const raw = localStorage.getItem(SETUP_LOCAL_KEY);
    if (raw) {
      return normalizePortalSetup(JSON.parse(raw) as Partial<PortalSetupSettings>);
    }
  } catch {
    // ignore
  }
  return DEFAULT_PORTAL_SETUP;
}

export function applyPortalSetupToDOM(setup: PortalSetupSettings): void {
  const root = document.documentElement;
  root.style.fontSize = `${setup.fontSize}px`;

  const palette =
    setup.themeId === 'custom'
      ? generatePaletteFromHex(setup.customThemeColor || '#ea580c')
      : PORTAL_THEMES.find((t) => t.id === setup.themeId) ?? PORTAL_THEMES[0];

  for (const [shade, hex] of Object.entries(palette.shades)) {
    root.style.setProperty(`--color-orange-${shade}`, hex);
  }
  root.style.setProperty('--color-slate-50', palette.pageBg);

  // Update browser tab Favicon dynamically
  let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (setup.faviconDataUrl) {
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = setup.faviconDataUrl;
  } else if (iconLink) {
    iconLink.remove();
  }

  try {
    localStorage.setItem(SETUP_LOCAL_KEY, JSON.stringify(setup));
  } catch {
    // ignore
  }
}

export function resizeLogoFileToDataUrl(file: File, maxDim = 220): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      if (
        file.type === 'image/svg+xml' ||
        file.type === 'image/x-icon' ||
        result.length <= 35000
      ) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
