/**
 * Profile Banner Presets, Accent Colors, Status Photo Filters, Gradients & Stickers
 * Shared constants and client-side image compression helpers for KampusKash Profile & Status.
 */

export const MAX_MOOD_NOTE_LENGTH = 60;

export const BANNER_PRESETS = [
  {
    id: 'onyx-mesh',
    label: 'Onyx Mesh',
    background:
      'radial-gradient(ellipse at 20% 25%, rgba(124, 58, 237, 0.42) 0%, transparent 55%), radial-gradient(ellipse at 85% 30%, rgba(79, 70, 229, 0.34) 0%, transparent 58%), linear-gradient(180deg, #12101B 0%, #09090B 100%)'
  },
  {
    id: 'cyber-violet',
    label: 'Cyber Violet',
    background:
      'linear-gradient(135deg, #4C1D95 0%, #7C3AED 44%, #1E1B4B 78%, #09090B 100%)'
  },
  {
    id: 'midnight-grid',
    label: 'Midnight Grid',
    background:
      'radial-gradient(circle at 80% 15%, rgba(124, 58, 237, 0.36) 0%, transparent 52%), radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px), linear-gradient(180deg, #0E0E14 0%, #09090B 100%)',
    backgroundSize: '100% 100%, 18px 18px, 100% 100%'
  },
  {
    id: 'aurora',
    label: 'Aurora',
    background:
      'radial-gradient(ellipse at 18% 20%, rgba(16, 185, 129, 0.38) 0%, transparent 54%), radial-gradient(ellipse at 55% 35%, rgba(6, 182, 212, 0.32) 0%, transparent 55%), radial-gradient(ellipse at 88% 25%, rgba(124, 58, 237, 0.44) 0%, transparent 58%), linear-gradient(180deg, #090D12 0%, #09090B 100%)'
  },
  {
    id: 'minimal-noir',
    label: 'Minimal Noir',
    background:
      'radial-gradient(ellipse at 50% 0%, rgba(255, 255, 255, 0.12) 0%, transparent 62%), linear-gradient(180deg, #18181B 0%, #09090B 100%)'
  },
  {
    id: 'crimson-dusk',
    label: 'Crimson Dusk',
    background:
      'radial-gradient(ellipse at 25% 20%, rgba(244, 63, 94, 0.42) 0%, transparent 55%), radial-gradient(ellipse at 80% 35%, rgba(124, 58, 237, 0.4) 0%, transparent 60%), linear-gradient(180deg, #180C16 0%, #09090B 100%)'
  }
];

export const PROFILE_ACCENT_COLORS = [
  { id: 'violet', label: 'Violet', hex: '#7C3AED', soft: 'rgba(124, 58, 237, 0.18)', border: 'rgba(167, 139, 250, 0.42)', text: '#C4B5FD' },
  { id: 'emerald', label: 'Emerald', hex: '#10B981', soft: 'rgba(16, 185, 129, 0.16)', border: 'rgba(52, 211, 153, 0.4)', text: '#6EE7B7' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4', soft: 'rgba(6, 182, 212, 0.16)', border: 'rgba(34, 211, 238, 0.4)', text: '#67E8F9' },
  { id: 'rose', label: 'Rose', hex: '#F43F5E', soft: 'rgba(244, 63, 94, 0.16)', border: 'rgba(251, 113, 133, 0.4)', text: '#FDA4AF' },
  { id: 'amber', label: 'Amber', hex: '#F59E0B', soft: 'rgba(245, 158, 11, 0.16)', border: 'rgba(251, 191, 36, 0.4)', text: '#FCD34D' }
];

export function resolveAccentTheme(accentHexOrId) {
  if (!accentHexOrId) return PROFILE_ACCENT_COLORS[0];
  const key = String(accentHexOrId).trim().toLowerCase();
  return (
    PROFILE_ACCENT_COLORS.find(
      (c) => c.id === key || c.hex.toLowerCase() === key
    ) || PROFILE_ACCENT_COLORS[0]
  );
}

export function resolveBannerPreset(presetId) {
  return BANNER_PRESETS.find((p) => p.id === presetId) || BANNER_PRESETS[0];
}

export const STATUS_FILTERS = [
  { id: 'original', label: 'Original', css: 'none' },
  { id: 'onyx-mono', label: 'Onyx Mono', css: 'grayscale(100%) contrast(132%) brightness(96%)' },
  { id: 'violet-mood', label: 'Violet Mood', css: 'saturate(130%) contrast(112%) sepia(18%) hue-rotate(218deg)' },
  { id: 'warm-film', label: 'Warm Film', css: 'sepia(28%) saturate(126%) contrast(106%) brightness(102%)' },
  { id: 'fade', label: 'Fade', css: 'contrast(84%) brightness(110%) saturate(78%)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(160%) contrast(114%)' },
  { id: 'retro', label: 'Retro', css: 'sepia(48%) contrast(114%) brightness(95%) hue-rotate(-10deg)' }
];

export function resolveStatusFilterCss(filterId) {
  const found = STATUS_FILTERS.find((f) => f.id === filterId);
  return found ? found.css : 'none';
}

export const STATUS_BG_GRADIENTS = [
  { id: 'onyx-violet', label: 'Onyx Violet', css: 'linear-gradient(160deg, #1E1136 0%, #09090B 55%, #2E1065 100%)' },
  { id: 'cyber-glow', label: 'Cyber Glow', css: 'linear-gradient(145deg, #4C1D95 0%, #7C3AED 48%, #09090B 100%)' },
  { id: 'emerald-night', label: 'Emerald Night', css: 'linear-gradient(155deg, #064E3B 0%, #09090B 60%, #10B981 100%)' },
  { id: 'ocean-pulse', label: 'Ocean Pulse', css: 'linear-gradient(155deg, #0C4A6E 0%, #09090B 56%, #4F46E5 100%)' },
  { id: 'rose-velvet', label: 'Rose Velvet', css: 'linear-gradient(155deg, #881337 0%, #09090B 58%, #6D28D9 100%)' },
  { id: 'pure-onyx', label: 'Pure Onyx', css: 'radial-gradient(circle at 50% 35%, #27272A 0%, #09090B 72%)' }
];

export const STATUS_FONT_STYLES = [
  { id: 'sans', label: 'Sans', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 700, letterSpacing: '-0.02em' },
  { id: 'mono', label: 'Mono', fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontWeight: 600, letterSpacing: '-0.01em' },
  { id: 'serif', label: 'Serif', fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, letterSpacing: '0em' },
  { id: 'display', label: 'Display', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontWeight: 900, letterSpacing: '-0.04em', textTransform: 'uppercase' }
];

export function resolveStatusFontStyle(fontId) {
  return STATUS_FONT_STYLES.find((f) => f.id === fontId) || STATUS_FONT_STYLES[0];
}

export const STATUS_STICKERS = [
  '☕ Grinding FYP',
  '🔥 Budget Streak',
  '🍜 Mamak Run',
  '📚 Library Mode',
  '💸 Saving Mode',
  '🎓 Campus Life',
  '🎧 Vibing',
  '✨ Blessed'
];

export const STATUS_QUICK_REACTIONS = ['🔥', '😂', '💜', '😮', '👏'];

/**
 * Compresses an image File/Blob client-side on an offscreen canvas with optional CSS filter.
 * Returns { blob, dataUrl, width, height }.
 */
export async function compressImageToJpeg(file, { maxWidth = 1200, maxHeight = 1200, quality = 0.84, filterCss = 'none' } = {}) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Image compression requires a browser environment.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image.'));
      el.src = objectUrl;
    });

    const ratio = Math.min(maxWidth / (img.width || maxWidth), maxHeight / (img.height || maxHeight), 1);
    const width = Math.max(1, Math.round((img.width || maxWidth) * ratio));
    const height = Math.max(1, Math.round((img.height || maxHeight) * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (filterCss && filterCss !== 'none') {
      ctx.filter = filterCss;
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return { blob, dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
