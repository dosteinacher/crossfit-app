import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  OPEN_WORKOUTS, OPEN_YEARS, compareOpenIds, filterOpen, openById, openByYear, openLines, openStamp, openStats,
} from './openWorkouts';

describe('openWorkouts data', () => {
  it('has 73 workouts over 16 years, 2011–2026', () => {
    assert.equal(OPEN_WORKOUTS.length, 73);
    assert.equal(OPEN_YEARS.length, 16);
    assert.deepEqual([OPEN_YEARS[OPEN_YEARS.length - 1], OPEN_YEARS[0]], [2011, 2026]);
    assert.deepEqual(openStats(), { first: 2011, last: 2026, seasons: 16, workouts: 73, repeats: 10 });
  });

  it('has unique ids, and every repeat points to an earlier existing workout', () => {
    const ids = OPEN_WORKOUTS.map((w) => w.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const w of OPEN_WORKOUTS.filter((x) => x.repeatOf)) {
      const orig = openById(w.repeatOf!);
      assert.ok(orig, `${w.id} repeats missing ${w.repeatOf}`);
      assert.ok(orig!.year < w.year, `${w.id} repeats a later workout`);
    }
  });

  it('marks exactly the four partly confirmed workouts', () => {
    assert.deepEqual(OPEN_WORKOUTS.filter((w) => w.unverified).map((w) => w.id).sort(compareOpenIds), ['20.4', '21.2', '24.1', '25.3']);
  });

  it('counts per year match the source', () => {
    const count = (y: number) => openByYear(y).length;
    assert.deepEqual([2011, 2015, 2018, 2021, 2023, 2022, 2026].map(count), [6, 6, 6, 4, 4, 3, 3]);
  });

  it('has the same number of kg and lb lines, and kg lines carry no lb', () => {
    for (const w of OPEN_WORKOUTS) {
      assert.equal(w.lines_kg.length, w.lines_lb.length, w.id);
      assert.ok(w.lines_kg.length > 0, w.id);
      for (const l of w.lines_kg) assert.ok(!/\d\s?lb\b/.test(l), `${w.id}: ${l}`);
    }
  });
});

describe('openWorkouts helpers', () => {
  it('sorts ids numerically', () => {
    assert.deepEqual(['15.2', '15.1a', '15.1'].sort(compareOpenIds), ['15.1', '15.1a', '15.2']);
    assert.deepEqual(openByYear(2023).map((w) => w.id), ['23.1', '23.2A', '23.2B', '23.3']);
  });

  it('filters by movement, format, time and equipment', () => {
    assert.equal(filterOpen({ year: 'all', query: 'thruster' }).length, 16);
    assert.deepEqual(
      filterOpen({ year: 'all', equipment: ['Rower', 'Wall Ball'] }).map((w) => w.id).sort(compareOpenIds),
      ['14.4', '16.4', '17.4', '19.1', '20.5', '23.1'],
    );
    const shortAmraps = filterOpen({ year: 'all', format: 'AMRAP', time: 'short' });
    assert.ok(shortAmraps.length > 0);
    assert.ok(shortAmraps.every((w) => w.format === 'AMRAP' && (w.minutes ?? 99) <= 10));
    assert.equal(filterOpen({ year: 2026 }).length, 3);
  });

  it('builds stamps', () => {
    assert.equal(openStamp(openById('24.2')!), 'AMRAP · 20′');
    assert.equal(openStamp(openById('26.1')!), 'FOR TIME · CAP 12′');
    assert.equal(openStamp(openById('23.3')!), 'LADDER · START 6′');
  });

  it('returns lines in the chosen unit', () => {
    const w = openById('11.4')!;
    assert.ok(openLines(w, 'lb').some((l) => l.includes('120/90 lb')));
    assert.ok(openLines(w, 'kg').some((l) => l.includes('54/41 kg')));
  });
});
