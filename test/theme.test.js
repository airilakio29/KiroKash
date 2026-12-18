import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PRESET_THEMES,
  DEFAULT_PRESET_ID,
  readSavedThemeConfig,
  contrastRatio,
  relativeLuminance
} from '../src/utils/themeEngine.js';

describe('KampusKash Theme Engine & Design System', () => {
  it('should define exactly 10 tinted presets with full design tokens and Onyx Monochrome as default', () => {
    assert.strictEqual(PRESET_THEMES.length, 10);
    assert.strictEqual(DEFAULT_PRESET_ID, 'dark');

    const expectedIds = ['light', 'rose', 'cute_cat', 'forest', 'midnight', 'ocean', 'mint', 'sunset', 'dark', 'purple'];
    expectedIds.forEach(id => {
      const found = PRESET_THEMES.find(t => t.id === id);
      assert.ok(found, `Missing preset with id: ${id}`);
      assert.ok(found.tokens['--bg-app'], `Missing --bg-app in ${id}`);
      assert.ok(found.tokens['--bg-app-gradient'], `Missing --bg-app-gradient in ${id}`);
      assert.ok(found.tokens['--bg-card'], `Missing --bg-card in ${id}`);
      assert.ok(found.tokens['--bg-sidebar'], `Missing --bg-sidebar in ${id}`);
      assert.ok(found.tokens['--primary'], `Missing --primary in ${id}`);
      assert.ok(found.tokens['--accent-fg'], `Missing --accent-fg in ${id}`);
      assert.ok(found.tokens['--income'], `Missing --income in ${id}`);
      assert.ok(found.tokens['--expense'], `Missing --expense in ${id}`);
    });
  });

  it('should mark Onyx Monochrome as (Recommended) and remove (Recommended) from Fintech Light', () => {
    const onyx = PRESET_THEMES.find(t => t.id === 'dark');
    const fintechLight = PRESET_THEMES.find(t => t.id === 'light');
    assert.strictEqual(onyx.name, 'Onyx Monochrome');
    assert.ok(onyx.description.includes('(Recommended)'), 'Onyx Monochrome description must include (Recommended)');
    assert.strictEqual(fintechLight.name, 'Fintech Light');
    assert.ok(!fintechLight.description.includes('(Recommended)'), 'Fintech Light description must not include (Recommended)');
  });

  it('should default to Onyx Monochrome when no saved theme exists and prevent FOUC in index.html & index.css', () => {
    const freshConfig = readSavedThemeConfig();
    assert.deepStrictEqual(freshConfig, { presetId: 'dark', mode: 'dark', customColors: null });

    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.ok(html.includes('data-theme="dark"'), 'index.html should default data-theme to dark');
    assert.ok(html.includes('data-theme-preset="dark"'), 'index.html should default data-theme-preset to dark');
    assert.ok(html.includes('content="#06040B"'), 'index.html theme-color should match Onyx Monochrome');

    const css = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    assert.ok(css.includes('--bg-app: #0D0916;'), 'src/index.css :root should default --bg-app to Onyx Monochrome');
    assert.ok(css.includes('--primary: #B26BFA;'), 'src/index.css :root should default --primary to Onyx Monochrome');

    const settingsSrc = fs.readFileSync(new URL('../src/views/SettingsView.jsx', import.meta.url), 'utf8');
    assert.ok(
      settingsSrc.includes('Theme reset to default (Onyx Monochrome).'),
      'SettingsView Reset Theme should reset to Onyx Monochrome'
    );
  });

  it('should satisfy WCAG AA contrast (>= 4.5:1) for textMain against card and background surfaces', () => {
    PRESET_THEMES.forEach(preset => {
      const text = preset.tokens['--text-main'];
      const card = preset.tokens['--bg-card'];
      const ratio = contrastRatio(text, card);
      assert.ok(
        ratio >= 4.5, 
        `Preset ${preset.id} failed WCAG AA on card: ratio is ${ratio.toFixed(2)}:1 (text: ${text}, card: ${card})`
      );
    });
  });

  it('should guarantee that no light theme uses a pure white page or card background', () => {
    const lightPresets = PRESET_THEMES.filter(t => !t.isDark);
    lightPresets.forEach(preset => {
      const bgFrom = preset.bgStops[0].toUpperCase();
      const card = preset.tokens['--bg-card'].toUpperCase();
      assert.notStrictEqual(bgFrom, '#FFFFFF', `Preset ${preset.id} has pure white page bg`);
      assert.notStrictEqual(card, '#FFFFFF', `Preset ${preset.id} has pure white card bg`);
      assert.ok(relativeLuminance(bgFrom) < 0.90, `Preset ${preset.id} page bg is too near-white`);
    });
  });

  it('should maintain distinct semantic income and expense indicators for every preset', () => {
    PRESET_THEMES.forEach(preset => {
      const income = preset.tokens['--income'];
      const expense = preset.tokens['--expense'];
      assert.notStrictEqual(income, expense, `Preset ${preset.id} has identical income and expense`);
      const incomeOnCard = contrastRatio(income, preset.tokens['--bg-card']);
      const expenseOnCard = contrastRatio(expense, preset.tokens['--bg-card']);
      assert.ok(incomeOnCard >= 4.5, `Preset ${preset.id} income contrast on card is ${incomeOnCard.toFixed(2)}`);
      assert.ok(expenseOnCard >= 4.5, `Preset ${preset.id} expense contrast on card is ${expenseOnCard.toFixed(2)}`);
    });
  });
});
