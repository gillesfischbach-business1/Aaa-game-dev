import { describe, expect, it } from 'vitest';
import { PROFILES, pickQuality } from '../src/game/quality';

const pc = (renderer: string, cores = 4) => pickQuality({ renderer, cores, mobile: false });

describe('Grafikstufe nach Grafikchip', () => {
  it('GeForce GT 750M (dieser Rechner, gemessen) -> hoch', () => {
    expect(pc('ANGLE (NVIDIA, NVIDIA GeForce GT 750M (0x00000FE4) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('high');
    expect(pc('ANGLE (NVIDIA, NVIDIA GeForce GT 740M Direct3D11)')).toBe('mid');
  });
  it('Intel HD Graphics 4400 / Family -> niedrig', () => {
    expect(pc('ANGLE (Intel, Intel(R) HD Graphics 4400 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('low');
    expect(pc('ANGLE (Intel, Intel(R) HD Graphics Family Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('low');
  });
  it('Intel HD 620 / UHD / Iris -> mittel', () => {
    expect(pc('ANGLE (Intel, Intel(R) HD Graphics 620 Direct3D11)')).toBe('mid');
    expect(pc('ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11)')).toBe('mid');
  });
  it('Software-Rendering und Handys -> niedrig', () => {
    expect(pc('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', 16)).toBe('low');
    expect(pickQuality({ renderer: 'Adreno 740', cores: 8, mobile: true })).toBe('low');
  });
  it('moderne Karte -> hoch', () => {
    expect(pc('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 4)).toBe('high');
    expect(pc('ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11)', 8)).toBe('high');
  });
  it('unbekannt mit 4 Kernen -> mittel', () => {
    expect(pc('', 4)).toBe('mid');
  });
  it('mittel liegt zwischen niedrig und hoch', () => {
    expect(PROFILES.mid.trees).toBeGreaterThan(PROFILES.low.trees);
    expect(PROFILES.mid.trees).toBeLessThan(PROFILES.high.trees);
    expect(PROFILES.mid.shadows).toBe(true);
  });
});
