import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  HERO_LETTERS, HERO_WORKOUTS, filterHeroes, heroById, heroLetter, heroLines, heroRx, heroStamp, heroStats, heroToNotation,
} from './heroWorkouts';
import { parseWorkout } from './workoutNotation';

describe('heroWorkouts data', () => {
  it('has 244 CrossFit Hero workouts from the official list plus 15 from the supplement', () => {
    assert.equal(HERO_WORKOUTS.length, 259);
    const stats = heroStats();
    assert.equal(stats.official, 254); // 244 from the PDF + 10 newer from the CrossFit directory
    assert.equal(stats.tributes, 5);
    assert.equal(stats.first, 2005);
  });

  it('has unique ids, a name, lines and a link for every workout', () => {
    const ids = HERO_WORKOUTS.map((w) => w.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const w of HERO_WORKOUTS) {
      assert.ok(w.name && w.lines_lb.length > 0, w.id);
      assert.match(w.url, /^https:\/\//, w.id);
      assert.equal(w.lines_kg.length, w.lines_lb.length, w.id);
      assert.equal(w.rx_kg.length, w.rx_lb.length, w.id);
    }
  });

  it('is sorted A–Z and the letter bar covers every name', () => {
    const names = HERO_WORKOUTS.map((w) => w.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })));
    for (const w of HERO_WORKOUTS) assert.ok(HERO_LETTERS.includes(heroLetter(w)));
    assert.equal(heroLetter(heroById('31heroes')!), '#');
  });

  it('keeps the classics as published', () => {
    const murph = heroById('murph')!;
    assert.deepEqual(murph.lines_lb.slice(0, 6), ['For time:', '1-mile run', '100 pull-ups', '200 push-ups', '300 squats', '1-mile run']);
    assert.ok(murph.vest);
    const dt = heroById('dt')!;
    assert.deepEqual(dt.lines_lb, ['5 rounds for time of:', '12 deadlifts', '9 hang power cleans', '6 push jerks']);
    assert.deepEqual(dt.rx_lb, ['♀ 105 lb', '♂ 155 lb']);
    assert.equal(heroById('jt')!.lines_lb[0], '21-15-9 reps for time of:');
  });

  it('fixes the supplement: Restrepo in the official order, TommyG3x marked to check', () => {
    assert.deepEqual(heroById('restrepo')!.lines_lb.slice(1), [
      '400-meter run', '7 strict pull-ups', '7 strict handstand push-ups', '20 toes-to-bars',
      '22 alternating dumbbell snatches', '200-meter dumbbell carry',
    ]);
    assert.deepEqual(HERO_WORKOUTS.filter((w) => w.unverified).map((w) => w.id), ['tommyg3x']);
  });

  it('converts loads, boxes and distances to metric and leaves no imperial units', () => {
    assert.deepEqual(heroRx(heroById('dt')!, 'kg'), ['♀ 48 kg', '♂ 70 kg']);
    assert.deepEqual(heroRx(heroById('restrepo')!, 'kg'), ['♀ 15-kg dumbbell', '♂ 22.5-kg dumbbell']);
    assert.deepEqual(heroRx(heroById('operation-red-wings')!, 'kg'), ['♀ 50-cm box, 24-kg kettlebell', '♂ 60-cm box, 32-kg kettlebell']);
    assert.equal(heroLines(heroById('murph')!, 'kg')[1], '1.6-km run');
    assert.ok(heroLines(heroById('ryan-comas')!, 'kg')[1].startsWith('325-m versa climb'));
    for (const w of HERO_WORKOUTS) {
      for (const line of [...w.lines_kg, ...w.rx_kg]) {
        assert.doesNotMatch(line, /\d[- ]?(?:lb|lbs|pounds?|inch(?:es)?|foot|feet|ft|yards?)\b/, `${w.id}: ${line}`);
      }
    }
  });

  it('detects format, minutes, vest and team', () => {
    assert.equal(heroById('murph')!.format, 'For Time');
    assert.deepEqual([heroById('robbie')!.format, heroById('robbie')!.minutes], ['AMRAP', 25]);
    assert.deepEqual([heroById('jack-s-triangle')!.format, heroById('jack-s-triangle')!.minutes], ['Other', 23]);
    assert.ok(heroById('gavin')!.vest);
    assert.ok(heroById('partner-weston')!.team && heroById('31heroes')!.team);
    assert.ok(!heroById('dt')!.team);
  });
});

describe('heroWorkouts filters and helpers', () => {
  it('filters by letter, name or movement, format, equipment, vest, team and source', () => {
    assert.ok(filterHeroes({ letter: 'M' }).every((w) => w.name.toUpperCase().startsWith('M')));
    assert.ok(filterHeroes({ query: 'murph' }).some((w) => w.id === 'murph'));
    assert.ok(filterHeroes({ query: 'rope climb' }).some((w) => w.id === 'tommy-v'));
    assert.ok(filterHeroes({ format: 'AMRAP' }).every((w) => w.format === 'AMRAP'));
    assert.ok(filterHeroes({ equipment: ['Kettlebell', 'Box'] }).some((w) => w.id === 'operation-red-wings'));
    assert.ok(filterHeroes({ vest: true }).every((w) => w.vest));
    assert.ok(filterHeroes({ team: true }).every((w) => w.team));
    assert.deepEqual(filterHeroes({ source: 'tribute' }).map((w) => w.id).sort(),
      ['31heroes', 'amanda', 'kalsu', 'lazar-dukic-nero', 'lazar-dukic-ttt']);
  });

  it('builds stamps', () => {
    assert.equal(heroStamp(heroById('murph')!), 'FOR TIME');
    assert.equal(heroStamp(heroById('robbie')!), 'AMRAP · 25′');
    assert.equal(heroStamp(heroById('jack-s-triangle')!), 'CLOCK · 23′');
  });

  it('turns workouts into PURE notation that parses back', () => {
    assert.deepEqual(heroToNotation(heroById('dt')!, 'kg').split('\n'), [
      '# DT | For Time', '5 rounds for time of:', '12 deadlifts', '9 hang power cleans', '6 push jerks', '- ♂ 70 kg', '- ♀ 48 kg',
    ]);
    assert.ok(heroToNotation(heroById('tommyg3x')!).includes('! Check the official version: crossfit.com/benchmark/tommyg3x'));
    assert.ok(heroToNotation(heroById('robbie')!).startsWith('# Robbie | 25 | AMRAP'));
    for (const w of HERO_WORKOUTS) {
      const parsed = parseWorkout(heroToNotation(w, 'kg'));
      assert.equal(parsed.parts.length, 1, w.id);
      assert.equal(parsed.parts[0].title, w.name, w.id);
    }
  });
});
