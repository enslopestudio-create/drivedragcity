import * as THREE from 'three';
import { PlateStyle } from '../types';

function makeNormalFromHeight(
  size: number,
  strength: number,
  heightAt: (x: number, y: number) => number,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightAt(x, y);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createRoadTexture(surface: 'asphalt' | 'dirt' | 'drag', maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (surface === 'dirt') {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#4E341A');
    grad.addColorStop(0.16, '#75532E');
    grad.addColorStop(0.36, '#654424');
    grad.addColorStop(0.5, '#7E5A35');
    grad.addColorStop(0.68, '#624222');
    grad.addColorStop(0.85, '#785530');
    grad.addColorStop(1, '#4A3017');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Dual realistic tire track ruts
    for (const rx of [210, 700]) {
      const rut = ctx.createLinearGradient(rx, 0, rx + 114, 0);
      rut.addColorStop(0, 'rgba(38,20,8,0)');
      rut.addColorStop(0.3, 'rgba(38,20,8,0.42)');
      rut.addColorStop(0.7, 'rgba(38,20,8,0.42)');
      rut.addColorStop(1, 'rgba(38,20,8,0)');
      ctx.fillStyle = rut;
      ctx.fillRect(rx, 0, 114, size);
    }

    // Pebbles, dry soil & stone flecks
    for (let i = 0; i < 4200; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const r = 1.5 + Math.random() * 5.5;
      ctx.fillStyle =
        i % 4 === 0
          ? '#3F2712'
          : i % 4 === 1
            ? '#9A7247'
            : i % 4 === 2
              ? '#805A34'
              : '#A88459';
      ctx.beginPath();
      ctx.arc(px, py, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Rich realistic Indonesian asphalt with center crown gradient
    const roadGrad = ctx.createLinearGradient(0, 0, size, 0);
    if (surface === 'drag') {
      roadGrad.addColorStop(0, '#141B27');
      roadGrad.addColorStop(0.5, '#1D2738');
      roadGrad.addColorStop(1, '#141B27');
    } else {
      roadGrad.addColorStop(0, '#1F2735');
      roadGrad.addColorStop(0.5, '#2B3547');
      roadGrad.addColorStop(1, '#1F2735');
    }
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, 0, size, size);

    // Concrete curb / shoulder apron
    ctx.fillStyle = '#525E70';
    ctx.fillRect(0, 0, 22, size);
    ctx.fillRect(size - 22, 0, 22, size);
    ctx.fillStyle = '#334155';
    ctx.fillRect(22, 0, 6, size);
    ctx.fillRect(size - 28, 0, 6, size);

    // Dual wheel-path polish wear bands
    ctx.fillStyle = 'rgba(8, 12, 20, 0.25)';
    ctx.fillRect(195, 0, 155, size);
    ctx.fillRect(674, 0, 155, size);

    // Fine asphalt aggregate mineral speckle (stone chips)
    for (let i = 0; i < 9500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const shade = i % 5 === 0 ? 'rgba(255,255,255,0.065)' : i % 3 === 0 ? 'rgba(148,163,184,0.05)' : 'rgba(0,0,0,0.14)';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle hairline tar cracks
    ctx.strokeStyle = 'rgba(7, 10, 18, 0.45)';
    ctx.lineWidth = 2;
    for (let c = 0; c < 6; c++) {
      ctx.beginPath();
      let cx = 120 + Math.random() * (size - 240);
      let cy = Math.random() * size;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (Math.random() - 0.5) * 45;
        cy += 22 + Math.random() * 35;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Center lane dashes with crisp reflective paint look
    ctx.fillStyle = surface === 'drag' ? '#F59E0B' : '#F1F5F9';
    ctx.fillRect(496, 42, 32, 360);
    ctx.fillRect(496, 554, 32, 360);

    // Edge boundary road lines
    ctx.fillStyle = surface === 'drag' ? 'rgba(245, 158, 11, 0.85)' : 'rgba(248, 250, 252, 0.72)';
    ctx.fillRect(38, 0, 16, size);
    ctx.fillRect(size - 54, 0, 16, size);

    if (surface === 'drag') {
      // Heavy drag-racing rubber burnouts
      for (const rx of [255, 735]) {
        const burn = ctx.createLinearGradient(rx, 0, rx + 42, 0);
        burn.addColorStop(0, 'rgba(6, 9, 16, 0)');
        burn.addColorStop(0.5, 'rgba(6, 9, 16, 0.62)');
        burn.addColorStop(1, 'rgba(6, 9, 16, 0)');
        ctx.fillStyle = burn;
        ctx.fillRect(rx, 0, 42, size);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRoadNormalMap(surface: 'asphalt' | 'dirt', maxAnisotropy: number): THREE.DataTexture {
  const size = 256;
  const strength = surface === 'dirt' ? 3.2 : 1.7;
  // Deterministic micro-grain hash so tile repeats seamlessly
  return makeNormalFromHeight(
    size,
    strength,
    (x, y) => {
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const fine = h - Math.floor(h);
      if (surface === 'dirt') {
        const wave = Math.sin((x / size) * Math.PI * 4) * 0.35 + Math.cos((y / size) * Math.PI * 6) * 0.2;
        return fine * 0.55 + wave;
      }
      return fine * 0.45;
    },
    1,
    1,
    maxAnisotropy
  );
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#33651C';
  ctx.fillRect(0, 0, size, size);

  // Rich organic turf variation blotches
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(36, 76, 20, 0.36)'
        : i % 3 === 1
          ? 'rgba(78, 140, 42, 0.28)'
          : 'rgba(101, 163, 13, 0.16)';
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 16 + Math.random() * 44, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp grass blades & clover specks
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = i % 4 === 0 ? '#244A14' : i % 4 === 1 ? '#4E8D31' : i % 4 === 2 ? '#65A840' : '#78B84E';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 6 + Math.random() * 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGrassNormalMap(maxAnisotropy: number): THREE.DataTexture {
  return makeNormalFromHeight(
    256,
    2.2,
    (x, y) => {
      const n = Math.sin(x * 19.13 + y * 91.7) * 19381.23;
      return (n - Math.floor(n)) * 0.65;
    },
    48,
    48,
    maxAnisotropy
  );
}

export function createWaterNormalMap(maxAnisotropy: number): THREE.DataTexture {
  const size = 256;
  return makeNormalFromHeight(
    size,
    1.85,
    (x, y) => {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      return (
        Math.sin(u * 4 + Math.cos(v * 3)) * 0.35 +
        Math.cos(v * 6 - Math.sin(u * 2)) * 0.25 +
        Math.sin((u + v) * 9) * 0.12
      );
    },
    8,
    4,
    maxAnisotropy
  );
}

export function createWallNormalMap(maxAnisotropy: number): THREE.DataTexture {
  const size = 256;
  return makeNormalFromHeight(
    size,
    1.95,
    (x, y) => {
      // Lower stone wainscot courses + stucco plaster relief
      if (y > size * 0.78) {
        const row = Math.floor(y / 14);
        const colOffset = (row % 2) * 18;
        const seamY = y % 14 < 2 ? -0.45 : 0.25;
        const seamX = (x + colOffset) % 36 < 2 ? -0.45 : 0.25;
        return Math.min(seamY, seamX);
      }
      const n = Math.sin(x * 15.7 + y * 63.1) * 28413.17;
      return (n - Math.floor(n)) * 0.35;
    },
    1,
    1,
    maxAnisotropy
  );
}

export function createWallTexture(baseHex: string, maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle stucco plaster texture & horizontal architectural band
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 4, 4);
  }

  // Horizontal decorative facade molding band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, 442, w, 24);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(0, 466, w, 8);

  // Natural river-stone / exposed brick wainscoting at building base
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, h - 190, w, 190);
  for (let row = 0; row < 5; row++) {
    const sy = h - 190 + row * 38;
    const off = (row % 2) * 34;
    for (let sx = -34; sx < w; sx += 68) {
      ctx.fillStyle = (row + sx) % 3 === 0 ? '#64748B' : '#334155';
      ctx.fillRect(sx + off + 3, sy + 3, 62, 32);
    }
  }
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, h - 198, w, 10);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, w, h);

  // Detailed Double-Framed Glass Windows + Curtains & Warm Night Glow
  const cols = 4;
  const rows = 2;
  const padX = 72;
  const gapX = 52;
  const winW = (w - padX * 2 - gapX * (cols - 1)) / cols;
  const winH = 224;
  for (let r = 0; r < rows; r++) {
    const wy = 104 + r * 365;
    for (let c = 0; c < cols; c++) {
      const wx = padX + c * (winW + gapX);
      // Outer decorative architrave & window sill
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(wx - 14, wy - 14, winW + 28, winH + 28);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(wx - 6, wy - 6, winW + 12, winH + 12);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(wx - 18, wy + winH + 8, winW + 36, 16);

      // Reflective glass pane gradient
      const glassGrad = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH);
      glassGrad.addColorStop(0, '#0F172A');
      glassGrad.addColorStop(0.45, '#1E3A5F');
      glassGrad.addColorStop(1, '#0B1324');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, wy, winW, winH);

      // Subtle interior curtain folds
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
      ctx.fillRect(wx + 6, wy + 6, winW * 0.24, winH - 12);
      ctx.fillRect(wx + winW * 0.76 - 6, wy + 6, winW * 0.24, winH - 12);

      // Diagonal sky reflection highlight
      ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.beginPath();
      ctx.moveTo(wx + 10, wy + 10);
      ctx.lineTo(wx + winW * 0.6, wy + 10);
      ctx.lineTo(wx + 10, wy + winH * 0.65);
      ctx.closePath();
      ctx.fill();

      // Window cross mullions
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx + winW / 2 - 4, wy, 8, winH);
      ctx.fillRect(wx, wy + winH * 0.48, winW, 8);

      // All residential/village windows light up warmly at night!
      const glowGrad = emCtx.createRadialGradient(
        wx + winW / 2,
        wy + winH / 2,
        12,
        wx + winW / 2,
        wy + winH / 2,
        winW * 0.72
      );
      glowGrad.addColorStop(0, '#FEF08A');
      glowGrad.addColorStop(0.65, '#FDBA74');
      glowGrad.addColorStop(1, '#EA580C');
      emCtx.fillStyle = glowGrad;
      emCtx.fillRect(wx + 6, wy + 6, winW - 12, winH - 12);
      emCtx.fillStyle = '#1E293B';
      emCtx.fillRect(wx + winW / 2 - 4, wy, 8, winH);
      emCtx.fillRect(wx, wy + winH * 0.48, winW, 8);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;
  return { map, emissiveMap };
}

export function createRoofTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Indonesian genteng / ribbed roof tile rows
  for (let y = 0; y < size; y += 24) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, size, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y + 5, size, 3);
  }
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 0, 3, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPalmBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4B3326';
  ctx.fillRect(0, 0, 256, 512);

  // Diamond leaf-scar pattern characteristic of oil palm trunks
  for (let y = 0; y < 512; y += 24) {
    const offset = (y / 24) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 272; x += 32) {
      ctx.fillStyle = '#332016';
      ctx.beginPath();
      ctx.moveTo(x + offset, y);
      ctx.lineTo(x + offset + 14, y + 10);
      ctx.lineTo(x + offset, y + 20);
      ctx.lineTo(x + offset - 14, y + 10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#6B4D3B';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSignTexture(title: string, subtitle: string | undefined, accent: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
  bgGrad.addColorStop(0, '#0B1220');
  bgGrad.addColorStop(1, '#162033');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 236);

  // Brushed metallic sheen bar
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(18, 18, 988, 60);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 72px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, subtitle ? 96 : 128);

  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = 'bold 40px Plus Jakarta Sans, sans-serif';
    ctx.fillText(subtitle, 512, 182);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createLicensePlateTexture(
  plateText: string,
  style: PlateStyle,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  const palette: Record<PlateStyle, { bg: string; fg: string; border: string }> = {
    black: { bg: '#0A0E16', fg: '#F8FAFC', border: '#E2E8F0' },
    white: { bg: '#F8FAFC', fg: '#0F172A', border: '#1E293B' },
    yellow: { bg: '#FACC15', fg: '#0F172A', border: '#1E293B' },
    red: { bg: '#DC2626', fg: '#FFFFFF', border: '#FDE047' },
    gold: { bg: '#1E1B0E', fg: '#FDE047', border: '#F59E0B' },
  };
  const pal = palette[style] ?? palette.black;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 512, 224);

  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 208);

  // Embossed bolt rivets
  ctx.fillStyle = '#94A3B8';
  for (const bx of [138, 374]) {
    ctx.beginPath();
    ctx.arc(bx, 28, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const clean = (plateText || 'B 4412 EDC').toUpperCase().slice(0, 11);
  ctx.fillStyle = pal.fg;
  ctx.font = '900 76px Outfit, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 256, 94);

  ctx.font = 'bold 34px Plus Jakarta Sans, monospace';
  ctx.globalAlpha = 0.88;
  ctx.fillText('11 · 29  ENSLOPE', 256, 174);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
