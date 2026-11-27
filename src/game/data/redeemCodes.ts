export interface RedeemCodeDef {
  code: string;
  rewardMoney: number;
  label: string;
}

export const REDEEM_CODES: RedeemCodeDef[] = [
  {
    code: 'barurilis',
    rewardMoney: 50000,
    label: 'Bonus Rilis Perdana',
  },
  {
    code: 'new',
    rewardMoney: 100000,
    label: 'Hadiah Pemain Baru',
  },
  {
    code: 'newgames',
    rewardMoney: 600000,
    label: 'Paket Modifikasi Awal',
  },
  {
    code: 'gamebaru',
    rewardMoney: 5000000,
    label: 'Sultan Balap Kota',
  },
  {
    code: 'gamebarurilisdiindo',
    rewardMoney: 10000000,
    label: 'Mega Jackpot Indonesia',
  },
];

export function findRedeemCode(rawInput: string): RedeemCodeDef | undefined {
  const normalized = rawInput.trim().toLowerCase();
  if (!normalized) return undefined;
  return REDEEM_CODES.find((item) => item.code === normalized);
}
