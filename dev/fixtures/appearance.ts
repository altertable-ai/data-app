import { injectDataAppStyles } from '@altertable/data-app-react';
import {
  applyAppearance,
  normalizeAppearance,
  type AppearanceOptions,
} from '@altertable/data-app/appearance';

injectDataAppStyles();
let cleanup: (() => void) | undefined;
Object.assign(window, {
  setAppearance(options: AppearanceOptions) {
    cleanup?.();
    cleanup = applyAppearance(options);
  },
  clearAppearance() {
    cleanup?.();
    cleanup = undefined;
  },
});

const slots = [
  ...normalizeAppearance().chartColors.map((_, index) => index + 1),
  'other',
];
for (const index of slots) {
  const swatch = document.createElement('div');
  swatch.dataset.chart = String(index);
  swatch.style.backgroundColor = `var(--atbl-chart-${index})`;
  document.querySelector('#palette')!.append(swatch);
}

declare global {
  interface Window {
    setAppearance(options: AppearanceOptions): void;
    clearAppearance(): void;
  }
}
