import data from '../data/open-workouts.json';

export type OpenFormat = 'AMRAP' | 'For Time' | 'Ladder' | 'For Load' | 'Other';
export type OpenEquipment = 'Barbell' | 'Dumbbell' | 'Rower' | 'Wall Ball' | 'Box' | 'Rope' | 'Rig' | 'Handstand';
export type OpenUnit = 'kg' | 'lb';
export type OpenTime = 'all' | 'short' | 'medium' | 'long';

export type OpenWorkout = {
  id: string;
  year: number;
  format: OpenFormat;
  minutes: number | null;
  header: string;
  header_kg: string;
  lines_lb: string[];
  lines_kg: string[];
  repeatOf: string | null;
  unverified: boolean;
  equipment: OpenEquipment[];
};

export const OPEN_FORMATS: OpenFormat[] = ['AMRAP', 'For Time', 'Ladder', 'For Load'];
export const OPEN_EQUIPMENT: OpenEquipment[] = ['Barbell', 'Dumbbell', 'Rower', 'Wall Ball', 'Box', 'Rope', 'Rig', 'Handstand'];
export const OPEN_TIMES: Array<{ value: OpenTime; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'short', label: '≤10′' },
  { value: 'medium', label: '11–15′' },
  { value: 'long', label: '16′+' },
];

/** Numeric-aware id order: 15.1, 15.1a, 15.2, … 23.2A, 23.2B. */
export function compareOpenIds(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export const OPEN_WORKOUTS: OpenWorkout[] = (data as OpenWorkout[])
  .slice()
  .sort((a, b) => b.year - a.year || compareOpenIds(a.id, b.id));

export const OPEN_YEARS: number[] = [...new Set(OPEN_WORKOUTS.map((w) => w.year))].sort((a, b) => b - a);

export function openById(id: string): OpenWorkout | undefined {
  return OPEN_WORKOUTS.find((w) => w.id.toLowerCase() === id.toLowerCase());
}

export function openByYear(year: number): OpenWorkout[] {
  return OPEN_WORKOUTS.filter((w) => w.year === year);
}

export function openStats() {
  return {
    first: OPEN_YEARS[OPEN_YEARS.length - 1],
    last: OPEN_YEARS[0],
    seasons: OPEN_YEARS.length,
    workouts: OPEN_WORKOUTS.length,
    repeats: OPEN_WORKOUTS.filter((w) => w.repeatOf).length,
  };
}

export function matchesTime(w: OpenWorkout, time: OpenTime): boolean {
  if (time === 'all') return true;
  if (w.minutes == null) return false;
  if (time === 'short') return w.minutes <= 10;
  if (time === 'medium') return w.minutes > 10 && w.minutes <= 15;
  return w.minutes > 15;
}

export type OpenFilter = {
  year: number | 'all';
  query?: string;
  format?: OpenFormat | 'all';
  time?: OpenTime;
  equipment?: OpenEquipment[];
};

/** Year, movement search (lb text and id), format, time domain and equipment (all selected must be present). */
export function filterOpen(filter: OpenFilter, list: OpenWorkout[] = OPEN_WORKOUTS): OpenWorkout[] {
  const q = (filter.query || '').trim().toLowerCase();
  const fmt = filter.format || 'all';
  const time = filter.time || 'all';
  const eq = filter.equipment || [];
  return list.filter((w) =>
    (filter.year === 'all' || w.year === filter.year) &&
    (!q || w.id.toLowerCase().includes(q) || w.lines_lb.join(' ').toLowerCase().includes(q) || w.header.toLowerCase().includes(q)) &&
    (fmt === 'all' || w.format === fmt) &&
    matchesTime(w, time) &&
    eq.every((e) => w.equipment.includes(e)),
  );
}

export function openLines(w: OpenWorkout, unit: OpenUnit): string[] {
  return unit === 'kg' ? w.lines_kg : w.lines_lb;
}

export function openHeader(w: OpenWorkout, unit: OpenUnit): string {
  return unit === 'kg' ? w.header_kg : w.header;
}

/** Stamp text, e.g. "AMRAP · 20′", "FOR TIME · CAP 15′", "LADDER · START 6′". */
export function openStamp(w: OpenWorkout): string {
  const name = w.format === 'Other' ? 'OPEN' : w.format.toUpperCase();
  if (w.minutes == null) return name;
  const prefix = w.format === 'AMRAP' ? '' : w.format === 'Ladder' ? 'START ' : 'CAP ';
  return `${name} · ${prefix}${w.minutes}′`;
}

const SIMPLE_HEADER = /^(?:AMRAP|For time),?\s*\d+\s*min(?:\s*cap)?$/i;

/**
 * PURE notation for an Open workout, for the board and for "Plan as class".
 * Part line, then the header when it adds information, then one line per
 * movement (leading reps → movement, trailing "(… kg)" → "@ …"); other lines
 * become text lines ("- …"). Unverified workouts end with a note.
 */
export function openToNotation(w: OpenWorkout, unit: OpenUnit = 'kg'): string {
  const format = w.format === 'AMRAP' || w.format === 'For Time' || w.format === 'For Load' ? w.format : 'For Time';
  const head = ['# Open ' + w.id, w.minutes != null ? String(w.minutes) : '', format].filter(Boolean).join(' | ');
  const out = [head];
  const header = openHeader(w, unit);
  if (!SIMPLE_HEADER.test(header.trim())) out.push(header);
  for (const line of openLines(w, unit)) {
    const m = line.match(/^((?:\d[\d\-–…+.]*|Max)\s+)(.+)$/);
    if (!m) { out.push(`- ${line}`); continue; }
    const load = m[2].match(/\s*\(([^()]*\d[^()]*(?:kg|lb|cm)[^()]*)\)\s*$/);
    out.push(load ? `${m[1]}${m[2].slice(0, load.index).trim()} @ ${load[1]}` : `${m[1]}${m[2]}`);
  }
  if (w.unverified) out.push('! Check official standards: games.crossfit.com/workouts/open');
  return out.join('\n');
}
