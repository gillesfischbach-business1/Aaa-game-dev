// LUX98 – Grafikstufen und automatische Wahl nach Grafikchip.
// Reine Funktionen ohne Browser-Zugriff, damit die Wahl mit Vitest pruefbar ist.

export type Quality = 'high' | 'mid' | 'low';

/** Was eine Grafikstufe konkret einschaltet. */
export interface QualityProfile {
  /** Kantenglaettung (MSAA) */
  antialias: boolean;
  /** Obergrenze fuer die Pixeldichte (1 = Bildschirmaufloesung) */
  maxPixelRatio: number;
  /** Schatten der Sonne an/aus */
  shadows: boolean;
  /** Kantenlaenge der Schattenkarte in Pixeln */
  shadowMapSize: number;
  /** Weiche Schatten (teurer) statt einfacher Filterung */
  softShadows: boolean;
  /** Anzahl Baeume in der Stadt */
  trees: number;
  /** Autos im Verkehr */
  cars: number;
  /** Fussgaenger */
  pedestrians: number;
  /** Einfacher Farbhimmel statt Himmels-Shader */
  simpleSky: boolean;
}

export const PROFILES: Record<Quality, QualityProfile> = {
  high: { antialias: true, maxPixelRatio: 2, shadows: true, shadowMapSize: 2048, softShadows: true, trees: 3500, cars: 32, pedestrians: 80, simpleSky: false },
  // Fuer aeltere Notebook-Grafikchips (z. B. GeForce GT 6xxM/740M, Intel UHD) bei 1366x768
  mid: { antialias: true, maxPixelRatio: 1, shadows: true, shadowMapSize: 1024, softShadows: false, trees: 2000, cars: 22, pedestrians: 55, simpleSky: false },
  low: { antialias: false, maxPixelRatio: 1, shadows: false, shadowMapSize: 1024, softShadows: false, trees: 900, cars: 14, pedestrians: 30, simpleSky: true },
};

export const QUALITY_LABEL: Record<Quality, string> = { high: 'hoch', mid: 'mittel', low: 'niedrig' };

export interface DeviceInfo {
  /** Name des Grafikchips laut WEBGL_debug_renderer_info ('' wenn unbekannt) */
  renderer: string;
  cores: number;
  mobile: boolean;
}

/**
 * Waehlt die Grafikstufe aus dem Namen des Grafikchips.
 * Reihenfolge: Software-Rendering und Handys -> niedrig; bekannte schwache Chips -> niedrig;
 * aeltere Notebook-Chips -> mittel; sonst nach Prozessorkernen.
 */
export function pickQuality(d: DeviceInfo): Quality {
  const r = d.renderer;
  if (/swiftshader|llvmpipe|software|microsoft basic/i.test(r)) return 'low';
  if (d.mobile) return 'low';
  // Intel HD Graphics der 4./5. Generation (HD 4000-5600) und aelter
  if (/intel/i.test(r) && /\bhd graphics\b/i.test(r) && !/\bhd graphics [6-9]\d{2}\b/i.test(r)) return 'low';
  // GeForce GT 750M und neuere Notebookchips (7[5-9]xM, 8xxM, 9xxM): gemessen 56 Bilder/s auf "hoch"
  // bei 1366x768 (GT 750M, Nov. 2026, tests/e2e/gpu-bench.mjs) – so schnell wie "mittel"
  if (/\bgtx? ?(7[5-9]\d|[89]\d{2})m\b/i.test(r)) return 'high';
  // Aeltere NVIDIA-Notebookchips GT/GTX 6xxM-74xM, MX1xx; AMD Radeon R5/R7 M; Intel Iris/UHD
  if (/\bgtx? ?[6-9]\d{2}m\b|\bmx ?1\d{2}\b|radeon.*\br[5-7] m\d|\biris\b|\buhd graphics\b|\bhd graphics [6-9]\d{2}\b/i.test(r)) return 'mid';
  // Aeltere Desktop-Karten: GT 6xx-7xx, GTX 6xx, GTX 750
  if (/\bgt [6-7]\d{2}\b|\bgtx 6\d{2}\b|\bgtx 750\b/i.test(r)) return 'mid';
  if (r && d.cores >= 6) return 'high';
  if (/\b(rtx|gtx 1\d{3}|gtx 9[6-8]0|rx ?[4-7]\d{2,3}|radeon pro)\b/i.test(r)) return 'high';
  return 'mid';
}
