import React, { useEffect, useRef } from 'react';
import { Trophy, Bike, RotateCcw, Compass } from 'lucide-react';
import { BIKES, formatRupiah } from '../game/data/bikes';
import { SaveState } from '../game/types';

interface EndingCinematicProps {
  save: SaveState;
  onContinueFreeRoam: () => void;
  onPlayAgain: () => void;
}

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export const EndingCinematic: React.FC<EndingCinematicProps> = ({
  save,
  onContinueFreeRoam,
  onPlayAgain,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: FireworkParticle[] = [];
    const palette = ['#F59E0B', '#FACC15', '#38BDF8', '#10B981', '#F43F5E', '#FFFFFF'];
    let burstTimer = 0;

    const spawnBurst = () => {
      const cx = canvas.width * (0.15 + Math.random() * 0.7);
      const cy = canvas.height * (0.12 + Math.random() * 0.45);
      const color = palette[Math.floor(Math.random() * palette.length)];
      for (let i = 0; i < 65; i++) {
        const ang = (i / 65) * Math.PI * 2 + Math.random() * 0.2;
        const spd = 80 + Math.random() * 230;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1.2 + Math.random() * 0.7,
          maxLife: 1.9,
          color,
        });
      }
    };

    spawnBurst();
    spawnBurst();

    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      burstTimer += dt;
      if (burstTimer >= 0.55) {
        burstTimer = 0;
        spawnBurst();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const bestOverallTime = Object.values(save.bestTimes).length
    ? Math.min(...Object.values(save.bestTimes)).toFixed(2) + 's'
    : '5.95s';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex items-center justify-center p-4 overflow-y-auto">
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />

      <div className="relative z-10 max-w-3xl w-full rounded-3xl bg-slate-900/92 border border-amber-500/60 shadow-[0_0_80px_rgba(245,158,11,0.28)] p-8 md:p-10 text-center space-y-6">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-amber-500 text-slate-950 shadow-xl shadow-amber-500/30 mx-auto">
          <Trophy className="w-10 h-10" />
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold tracking-[0.25em] text-amber-400">
            ENSLOPE STUDIO · TAMAT 11/11 MISI UTAMA
          </div>
          <h1 className="font-display font-black text-3xl md:text-5xl text-white">
            LEGENDA DRAG DRIVE CITY
          </h1>
          <p className="text-sm md:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Dari seorang pemuda desa bermotor Mio standar, kamu telah menaklukkan preman jalanan, jalur lumpur sawah, hingga sindikat Grand Final. Seluruh warga Alun-Alun, SMA Harapan Desa, dan Bengkel Pak Jaya merayakan kemenanganmu!
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/40 inline-flex items-center gap-3 mx-auto">
          <Bike className="w-6 h-6 text-amber-400" />
          <div className="text-left">
            <div className="text-[11px] text-amber-300 font-semibold">Motor Juara Terbuka</div>
            <div className="font-display font-bold text-base text-white">
              Enslope Hyper-Drag X1 (Prototipe 368 km/j)
            </div>
          </div>
        </div>

        {/* Final Statistics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400">Koleksi Motor</div>
            <div className="font-mono-num font-bold text-xl text-amber-400">
              {save.ownedBikeIds.length}/{BIKES.length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400">Total Poin Balap</div>
            <div className="font-mono-num font-bold text-xl text-emerald-400">
              {save.racePoints}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400">Rekor Time Speed</div>
            <div className="font-mono-num font-bold text-xl text-sky-400">
              {bestOverallTime}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400">Total Kekayaan</div>
            <div className="font-mono-num font-bold text-sm md:text-base text-white mt-1">
              {formatRupiah(save.money)}
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">
          Side Quest Selesai: {save.completedSideQuests.length}/6 · Balapan Menang: {save.totalRacesWon} · Lawan Dikalahkan: {save.enemiesDefeated}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
          <button
            onClick={onContinueFreeRoam}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>Jelajah Bebas Pakai Hyper-Drag X1</span>
          </button>
          <button
            onClick={onPlayAgain}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-bold text-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Main Ulang dari Awal</span>
          </button>
        </div>
      </div>
    </div>
  );
};
