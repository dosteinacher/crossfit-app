import data from '../data/hero-workouts.json';

export type HeroFormat = 'For Time' | 'AMRAP' | 'Other';
export type HeroEquipment =
  | 'Barbell' | 'Dumbbell' | 'Kettlebell' | 'Rower' | 'Run' | 'Bike' | 'Box' | 'Rope' | 'Rig' | 'Wall Ball' | 'Sandbag';
export type HeroUnit = 'kg' | 'lb';
export type HeroSource = 'crossfit' | 'tribute';

export type HeroWorkout = {
  id: string;
  name: string;
  format: HeroFormat;
  minutes: number | null;
  lines_lb: string[];
  lines_kg: string[];
  /** Prescribed loads, one line for women (♀) and one for men (♂). */
  rx_lb: string[];
  rx_kg: string[];
  vest: boolean;
  team: boolean;
  equipment: HeroEquipment[];
  /** Official page (CrossFit) or the source of a community tribute. */
  url: string;
  posted: string | null;
  year: number | null;
  /** 'crossfit' = CrossFit Hero list, 'tribute' = memorial WOD from another source. */
  source: HeroSource;
  unverified: boolean;
};

export const HERO_FORMATS: HeroFormat[] = ['For Time', 'AMRAP', 'Other'];
export const HERO_EQUIPMENT: HeroEquipment[] = [
  'Barbell', 'Dumbbell', 'Kettlebell', 'Rower', 'Run', 'Bike', 'Box', 'Rope', 'Rig', 'Wall Ball', 'Sandbag',
];

/** First letter for the A–Z bar; names that start with a digit go under '#'. */
export function heroLetter(w: HeroWorkout): string {
  const c = w.name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
}

export function compareHeroNames(a: HeroWorkout, b: HeroWorkout): number {
  return a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });
}

export const HERO_WORKOUTS: HeroWorkout[] = (data as HeroWorkout[]).slice().sort(compareHeroNames);

export const HERO_LETTERS: string[] = [...new Set(HERO_WORKOUTS.map(heroLetter))].sort((a, b) =>
  a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b),
);

export function heroById(id: string): HeroWorkout | undefined {
  const key = id.toLowerCase();
  return HERO_WORKOUTS.find((w) => w.id === key);
}

export function heroStats() {
  const official = HERO_WORKOUTS.filter((w) => w.source === 'crossfit');
  const years = official.map((w) => w.year).filter((y): y is number => y != null);
  return {
    workouts: HERO_WORKOUTS.length,
    official: official.length,
    tributes: HERO_WORKOUTS.length - official.length,
    first: Math.min(...years),
  };
}

export type HeroFilter = {
  letter?: string | 'all';
  query?: string;
  format?: HeroFormat | 'all';
  equipment?: HeroEquipment[];
  vest?: boolean;
  team?: boolean;
  source?: HeroSource | 'all';
};

/** Name or movement search, A–Z letter, format, equipment (all must be present), vest, partner/team, source. */
export function filterHeroes(filter: HeroFilter, list: HeroWorkout[] = HERO_WORKOUTS): HeroWorkout[] {
  const q = (filter.query || '').trim().toLowerCase();
  const letter = filter.letter || 'all';
  const fmt = filter.format || 'all';
  const eq = filter.equipment || [];
  const source = filter.source || 'all';
  return list.filter((w) =>
    (letter === 'all' || heroLetter(w) === letter) &&
    (!q || w.name.toLowerCase().includes(q) || w.lines_lb.join(' ').toLowerCase().includes(q)) &&
    (fmt === 'all' || w.format === fmt) &&
    eq.every((e) => w.equipment.includes(e)) &&
    (!filter.vest || w.vest) &&
    (!filter.team || w.team) &&
    (source === 'all' || w.source === source),
  );
}

export function heroLines(w: HeroWorkout, unit: HeroUnit): string[] {
  return unit === 'kg' ? w.lines_kg : w.lines_lb;
}

export function heroRx(w: HeroWorkout, unit: HeroUnit): string[] {
  return unit === 'kg' ? w.rx_kg : w.rx_lb;
}

/** Stamp text, e.g. "FOR TIME", "AMRAP · 20′", "FOR TIME · CAP 30′", "CLOCK · 23′". */
export function heroStamp(w: HeroWorkout): string {
  const name = w.format === 'Other' ? 'CLOCK' : w.format.toUpperCase();
  if (w.minutes == null) return name;
  return `${name} · ${w.format === 'For Time' ? 'CAP ' : ''}${w.minutes}′`;
}

const PLAIN_FOR_TIME = /^for time:?$/i;

/**
 * PURE notation for a Hero workout, for the board and for "Plan as class".
 * Part line first; a plain "For time:" line is dropped because the part line
 * carries the format. Lines with leading reps stay as they are (the parser
 * reads "5 rounds for time of:" as a scheme and "21 thrusters" as a movement),
 * "Then," becomes a section, other lines become text lines. Rx loads follow
 * as text lines, men first. Workouts to check end with a note.
 */
export function heroToNotation(w: HeroWorkout, unit: HeroUnit = 'kg'): string {
  const format = w.format === 'Other' ? '' : w.format;
  const head = ['# ' + w.name, w.minutes != null ? String(w.minutes) : '', format].filter(Boolean).join(' | ');
  const out = [head];
  heroLines(w, unit).forEach((line, i) => {
    const text = line.trim();
    if (i === 0 && PLAIN_FOR_TIME.test(text)) return;
    if (/^then,?$/i.test(text)) { out.push('THEN'); return; }
    if (/^\d/.test(text) || /:$/.test(text)) { out.push(text); return; }
    out.push(`- ${text}`);
  });
  const rx = heroRx(w, unit);
  for (const line of [...rx].sort((a, b) => (a.startsWith('♂') ? -1 : 0) - (b.startsWith('♂') ? -1 : 0))) {
    out.push(`- ${line}`);
  }
  if (w.unverified) out.push(`! Check the official version: ${w.url.replace(/^https?:\/\/(www\.)?/, '')}`);
  return out.join('\n');
}
