import { SaveState } from '../types';
import { BIKES, computeBikeStats } from './bikes';

export interface MotorAchievement {
  id: string;
  title: string;
  description: string;
  rewardMoney: number;
  rewardPoints: number;
  evaluate: (save: SaveState) => { current: number; target: number; unlocked: boolean };
}

export const MOTOR_ACHIEVEMENTS: MotorAchievement[] = [
  {
    id: 'ach_mio_starter',
    title: 'Langkah Awal Mio',
    description: 'Memulai petualangan jalanan di Drag Drive City dengan Mio M3 125.',
    rewardMoney: 100000,
    rewardPoints: 50,
    evaluate: (save) => ({
      current: save.ownedBikeIds.includes('mio_m3') ? 1 : 0,
      target: 1,
      unlocked: save.ownedBikeIds.includes('mio_m3'),
    }),
  },
  {
    id: 'ach_collector_3',
    title: 'Kolektor Pemula (3 Motor)',
    description: 'Memiliki minimal 3 unit motor berbeda di garasi.',
    rewardMoney: 300000,
    rewardPoints: 120,
    evaluate: (save) => ({
      current: Math.min(3, save.ownedBikeIds.length),
      target: 3,
      unlocked: save.ownedBikeIds.length >= 3,
    }),
  },
  {
    id: 'ach_first_offroad',
    title: 'Penakluk Lumpur Sawah',
    description: 'Membuka motor Offroad pertama (KLX 150BF, CRF250 Rally, atau KTM EXC 350).',
    rewardMoney: 450000,
    rewardPoints: 180,
    evaluate: (save) => {
      const offroadIds = BIKES.filter((b) => b.category === 'OFFROAD').map((b) => b.id);
      const count = save.ownedBikeIds.filter((id) => offroadIds.includes(id)).length;
      return { current: Math.min(1, count), target: 1, unlocked: count >= 1 };
    },
  },
  {
    id: 'ach_all_offroad',
    title: 'Raja Trail & Reli (3/3 Offroad)',
    description: 'Mengoleksi ketiga motor Offroad melalui Side Quest 3, 5, dan 6.',
    rewardMoney: 1200000,
    rewardPoints: 350,
    evaluate: (save) => {
      const offroadIds = BIKES.filter((b) => b.category === 'OFFROAD').map((b) => b.id);
      const count = save.ownedBikeIds.filter((id) => offroadIds.includes(id)).length;
      return { current: count, target: 3, unlocked: count >= 3 };
    },
  },
  {
    id: 'ach_2tak_legend',
    title: 'Pecinta 2-Tak Legendaris',
    description: 'Membuka Ninja 150RR 2-Tak atau Yamaha RX-King Cobra.',
    rewardMoney: 600000,
    rewardPoints: 200,
    evaluate: (save) => {
      const has2Tak =
        save.ownedBikeIds.includes('ninja_150rr') || save.ownedBikeIds.includes('rx_king_cobra');
      return { current: has2Tak ? 1 : 0, target: 1, unlocked: has2Tak };
    },
  },
  {
    id: 'ach_mod_parts',
    title: 'Sultan Sparepart Bengkel',
    description: 'Memasang total 5 sparepart modifikasi pada koleksi motormu.',
    rewardMoney: 800000,
    rewardPoints: 240,
    evaluate: (save) => {
      let totalParts = 0;
      Object.values(save.bikeUpgrades).forEach((slots) => {
        totalParts += Object.values(slots).filter(Boolean).length;
      });
      return { current: Math.min(5, totalParts), target: 5, unlocked: totalParts >= 5 };
    },
  },
  {
    id: 'ach_sub_10s',
    title: 'Peluru Aspal (< 10 Detik)',
    description: 'Memiliki motor dengan Time Speed 400m di bawah 10.00 detik.',
    rewardMoney: 1500000,
    rewardPoints: 400,
    evaluate: (save) => {
      const hasSub10 = save.ownedBikeIds.some((id) => {
        const bike = BIKES.find((b) => b.id === id);
        if (!bike) return false;
        return computeBikeStats(bike, save.bikeUpgrades).timeSpeed < 10.0;
      });
      return { current: hasSub10 ? 1 : 0, target: 1, unlocked: hasSub10 };
    },
  },
  {
    id: 'ach_race_winner',
    title: 'Juara Lintasan (5 Kemenangan)',
    description: 'Memenangkan 5 kali balapan Drag 400m atau Reli Lumpur.',
    rewardMoney: 1000000,
    rewardPoints: 300,
    evaluate: (save) => ({
      current: Math.min(5, save.totalRacesWon),
      target: 5,
      unlocked: save.totalRacesWon >= 5,
    }),
  },
  {
    id: 'ach_hyper_legend',
    title: 'Kolektor Sempurna (18/18 Motor)',
    description: 'Membuka seluruh 18 motor di Drag Drive City termasuk Enslope Hyper-Drag X1.',
    rewardMoney: 5000000,
    rewardPoints: 1000,
    evaluate: (save) => ({
      current: save.ownedBikeIds.length,
      target: BIKES.length,
      unlocked: save.ownedBikeIds.length >= BIKES.length,
    }),
  },
];
