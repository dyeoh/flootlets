import { ActivityTerrain } from 'flootlets';

/** A small seeded random number generator (mulberry32), so the demo looks the same on every load. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Made-up orders per day for 26 weeks, Monday first: busier on weekdays, growing, some days empty. */
function demoOrders(weeks = 26): number[] {
  const random = seeded(7);
  return Array.from({ length: weeks * 7 }, (_, day) => {
    const weekend = day % 7 >= 5;
    const growth = 0.6 + (day / (weeks * 7)) * 0.8;
    if (random() < (weekend ? 0.45 : 0.08)) return 0;
    return Math.round((weekend ? 4 : 14) * growth * (0.4 + random() * 1.2));
  });
}

const orders = demoOrders();

export default function ActivityTerrainExample() {
  return (
    <ActivityTerrain
      class="w-full"
      title="Orders"
      data={orders}
      endDate="2026-12-13"
      locale="en-MY"
      unit={{ one: 'order', other: 'orders' }}
    />
  );
}
