'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { Loading } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import {
  OPEN_EQUIPMENT, OPEN_FORMATS, OPEN_TIMES, OPEN_YEARS,
  filterOpen, openById, openHeader, openLines, openStamp, openStats,
  type OpenEquipment, type OpenFormat, type OpenTime, type OpenUnit, type OpenWorkout,
} from '@/lib/openWorkouts';

const UNIT_KEY = 'pure.open.unit';

function chipClass(active: boolean) {
  return `min-h-11 rounded-sm border px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink/15 ${
    active ? 'border-ink bg-ink text-lime' : 'border-line bg-paper text-ink hover:bg-canvas'
  }`;
}

function OpenLibrary() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const stats = openStats();

  // Filters live in the URL so a filtered view can be shared.
  const yearParam = params.get('year');
  const year: number | 'all' = yearParam === 'all' ? 'all' : (yearParam && OPEN_YEARS.includes(Number(yearParam)) ? Number(yearParam) : OPEN_YEARS[0]);
  const query = params.get('q') || '';
  const fmtParam = params.get('format');
  const format: OpenFormat | 'all' = fmtParam && (OPEN_FORMATS as string[]).includes(fmtParam) ? (fmtParam as OpenFormat) : 'all';
  const timeParam = params.get('time') as OpenTime | null;
  const time: OpenTime = timeParam && OPEN_TIMES.some((t) => t.value === timeParam) ? timeParam : 'all';
  const equipment = (params.get('eq') || '').split(',').filter((e): e is OpenEquipment => (OPEN_EQUIPMENT as string[]).includes(e));
  const selectedParam = params.get('w');

  const [unit, setUnit] = useState<OpenUnit>('kg');
  const [searchText, setSearchText] = useState(query);
  const [showPlan, setShowPlan] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(UNIT_KEY);
      if (saved === 'kg' || saved === 'lb') setUnit(saved);
    } catch { /* storage can be unavailable */ }
  }, []);

  const chooseUnit = (next: OpenUnit) => {
    setUnit(next);
    try { window.localStorage.setItem(UNIT_KEY, next); } catch { /* ignore */ }
  };

  const update = useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value == null || value === '') next.delete(key);
      else next.set(key, value);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  // Debounce the movement search into the URL.
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (searchText !== query) update({ q: searchText || null });
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchText, query, update]);

  const list = useMemo(
    () => filterOpen({ year, query, format, time, equipment }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, query, format, time, equipment.join(',')],
  );

  const selected: OpenWorkout | undefined =
    (selectedParam && openById(selectedParam)) || list[0];

  useEffect(() => { setShowPlan(false); }, [selected?.id]);

  const toggleEquipment = (e: OpenEquipment) => {
    const next = equipment.includes(e) ? equipment.filter((x) => x !== e) : [...equipment, e];
    update({ eq: next.length ? next.join(',') : null });
  };

  const selectWorkout = (w: OpenWorkout) => update({ w: w.id });
  const openOriginal = (w: OpenWorkout) => {
    const orig = w.repeatOf ? openById(w.repeatOf) : undefined;
    if (!orig) return;
    update({ w: orig.id, year: year === 'all' ? 'all' : String(orig.year) });
  };

  return (
    <main className="min-h-screen bg-canvas pb-10">
      <section className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-6 px-4 pb-8 pt-9">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-[.16em] text-lime">Box mode · CrossFit Open</p>
            <h1 className="mt-2 font-display text-[64px] font-black uppercase leading-[.8] md:text-[110px]">The Open</h1>
            <p className="mt-3 text-[13px] font-bold uppercase tracking-[.12em] text-lime">
              {stats.first}–{stats.last} · {stats.seasons} seasons · {stats.workouts} workouts · {stats.repeats} repeats
            </p>
          </div>
          <div className="max-w-[420px] text-left md:text-right">
            <p className="text-[13px] font-bold uppercase tracking-[.14em] text-[#8A8D84]">Next Open</p>
            <p className="mt-1 font-display text-[30px] font-extrabold leading-none">27.1 · late February 2027</p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] px-4 py-6 md:py-8">
        <WorkoutsTabs />

        <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Year">
          <button type="button" aria-pressed={year === 'all'} onClick={() => update({ year: 'all', w: null })}
            className={`${chipClass(year === 'all')} font-display text-xl font-extrabold`}>All</button>
          {OPEN_YEARS.map((y) => (
            <button key={y} type="button" aria-pressed={year === y} onClick={() => update({ year: String(y), w: null })}
              className={`${chipClass(year === y)} font-display text-xl font-extrabold`}>{y}</button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-4 rounded-lg border border-line bg-paper p-4">
          <label className="flex w-full flex-col gap-1.5 sm:w-64">
            <span className="text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Movement</span>
            <input type="search" value={searchText} onChange={(e) => setSearchText(e.target.value)}
              placeholder="e.g. thrusters, wall balls"
              className="min-h-11 rounded-sm border border-line bg-paper px-3 text-base text-ink placeholder:text-ink-2 focus:border-ink focus:outline-none focus:ring-[3px] focus:ring-ink/15" />
          </label>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Format</legend>
            <div className="flex flex-wrap gap-1">
              {(['all', ...OPEN_FORMATS] as const).map((f) => (
                <button key={f} type="button" aria-pressed={format === f} onClick={() => update({ format: f === 'all' ? null : f })} className={chipClass(format === f)}>
                  {f === 'all' ? 'All' : f}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Time</legend>
            <div className="flex flex-wrap gap-1">
              {OPEN_TIMES.map((t) => (
                <button key={t.value} type="button" aria-pressed={time === t.value} onClick={() => update({ time: t.value === 'all' ? null : t.value })} className={chipClass(time === t.value)}>
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Equipment</legend>
            <div className="flex flex-wrap gap-1">
              {OPEN_EQUIPMENT.map((e) => (
                <button key={e} type="button" aria-pressed={equipment.includes(e)} onClick={() => toggleEquipment(e)} className={chipClass(equipment.includes(e))}>
                  {e}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1.5 md:ml-auto">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Units</legend>
            <div className="flex rounded-sm bg-line p-[3px]">
              {(['kg', 'lb'] as const).map((u) => (
                <button key={u} type="button" aria-pressed={unit === u} onClick={() => chooseUnit(u)}
                  className={`min-h-10 rounded-[7px] px-4 text-sm font-bold ${unit === u ? 'bg-paper text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}>{u}</button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="mt-7 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-[40px] font-black uppercase leading-none">{year === 'all' ? 'All years' : `Open ${year}`}</h2>
          <p className="text-[15px] font-semibold text-ink-2">{list.length} workout{list.length === 1 ? '' : 's'}</p>
        </div>

        <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {list.length === 0 && (
              <p className="rounded-lg border border-dashed border-[#9A9D94] bg-paper p-7 text-[17px] font-semibold md:col-span-2">
                No Open workout matches. Try another year or remove a filter.
              </p>
            )}
            {list.map((w) => {
              const lines = openLines(w, unit);
              const isSel = selected?.id === w.id;
              return (
                <button key={w.id} type="button" onClick={() => selectWorkout(w)} aria-pressed={isSel}
                  className={`flex flex-col gap-2.5 rounded-lg border-2 bg-paper p-5 text-left text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink/15 ${isSel ? 'border-ink' : 'border-line hover:border-ink-2'}`}>
                  <div className="flex w-full items-start justify-between gap-3">
                    <span className="font-display text-[64px] font-black leading-[.8]">{w.id}</span>
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-[3px] bg-lime px-2 font-display text-[17px] font-extrabold tracking-[.04em]">{openStamp(w)}</span>
                      {w.repeatOf && <span className="rounded-[3px] border-[1.5px] border-ink px-1.5 font-display text-[15px] font-extrabold tracking-[.04em]">REPEAT OF {w.repeatOf}</span>}
                      {w.unverified && <span className="rounded-[3px] border border-[#E5B800] bg-[#FFF4CC] px-1.5 text-xs font-bold">⚠ CHECK OFFICIAL</span>}
                    </div>
                  </div>
                  <div className="flex w-full flex-col gap-1">
                    {lines.slice(0, 3).map((l, i) => <span key={i} className="text-base font-semibold leading-snug">{l}</span>)}
                    {lines.length > 3 && <span className="text-sm text-ink-2">+ {lines.length - 3} more</span>}
                  </div>
                  <div className="flex w-full flex-wrap gap-1 border-t border-line-2 pt-2.5">
                    {w.equipment.map((e) => <span key={e} className="rounded-[4px] bg-canvas px-2 py-0.5 text-xs font-bold tracking-[.06em] text-ink-2">{e}</span>)}
                  </div>
                </button>
              );
            })}
          </div>

          {selected && (
            <aside className="flex flex-col gap-4 rounded-xl bg-ink p-6 text-white lg:sticky lg:top-6" aria-label={`Open workout ${selected.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-bold uppercase tracking-[.14em] text-[#8A8D84]">CrossFit Open {selected.year}</p>
                  <p className="mt-1.5 font-display text-[96px] font-black leading-[.78] text-lime md:text-[120px]">{selected.id}</p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded bg-lime px-2.5 py-0.5 font-display text-xl font-extrabold tracking-[.04em] text-ink">{openStamp(selected)}</span>
              </div>
              <p className="text-[17px] font-semibold text-[#C9CBC4]">{openHeader(selected, unit)}</p>
              <ul className="flex flex-col border-t-2 border-[#2A2C27]">
                {openLines(selected, unit).map((l, i) => (
                  <li key={i} className="border-b border-[#2A2C27] py-2.5 text-[19px] font-semibold leading-snug">{l}</li>
                ))}
              </ul>
              {selected.repeatOf && (
                <button type="button" onClick={() => openOriginal(selected)}
                  className="rounded-lg border border-[#3A3C36] bg-[#1E1F1B] px-3.5 py-3 text-left text-[15px] font-bold hover:border-[#8A8D84]">
                  🔁 Repeat of {selected.repeatOf} · Open the original →
                </button>
              )}
              {selected.unverified && (
                <p className="rounded-lg bg-[#FFF4CC] px-3.5 py-3 text-[15px] font-semibold text-ink">
                  ⚠ Details only partly confirmed. Check the official standards on{' '}
                  <a href="https://games.crossfit.com/workouts/open" target="_blank" rel="noreferrer" className="underline">games.crossfit.com</a> before class.
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {selected.equipment.map((e) => <span key={e} className="rounded-[4px] border border-[#3A3C36] px-2 py-0.5 text-xs font-bold tracking-[.06em] text-[#C9CBC4]">{e}</span>)}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled title="Coming in the next step"
                  className="min-h-11 rounded-lg border border-[#3A3C36] text-[15px] font-bold text-[#8A8D84]">Board</button>
                <button type="button" disabled title="Coming in the next step"
                  className="min-h-11 rounded-lg border border-[#3A3C36] text-[15px] font-bold text-[#8A8D84]">Cast to TV</button>
                <button type="button" onClick={() => setShowPlan((v) => !v)}
                  className="col-span-2 min-h-12 rounded-lg bg-lime text-[17px] font-bold text-ink">
                  {showPlan ? 'Hide class text' : 'Plan as class →'}
                </button>
              </div>
              {showPlan && (
                <p className="rounded-lg bg-[#1E1F1B] px-3.5 py-3 text-sm text-[#C9CBC4]">
                  Next step: this opens Create workout with {selected.id} already filled in and the date set to the next free class.
                </p>
              )}
            </aside>
          )}
        </div>

        <p className="mt-6 max-w-[900px] text-sm leading-relaxed text-ink-2">
          Loads converted from lb: barbells rounded to whole kg (95/65 lb → 43/29 kg), dumbbells 22.5/15 kg, boxes 60/50 cm.
          Text is shown as written in the source. Official standards and scaled versions: <a href="https://games.crossfit.com/workouts/open" target="_blank" rel="noreferrer" className="underline">games.crossfit.com</a>.
        </p>
      </div>
    </main>
  );
}

function WorkoutsTabs() {
  // The schedule tabs live on /workouts; here they link back. The Open tab is active.
  const tabs: Array<{ label: string; value: string }> = [
    { label: 'Upcoming', value: 'upcoming' },
    { label: 'All', value: 'all' },
    { label: 'Past', value: 'past' },
    { label: 'My Schedule', value: 'mine' },
  ];
  return (
    <nav aria-label="Workouts" className="flex flex-wrap items-center gap-3">
      <div className="flex gap-1 rounded-sm bg-line p-[3px]">
        {tabs.map((t) => (
          <Link key={t.value} href={`/workouts?filter=${t.value}`} className="flex min-h-10 items-center whitespace-nowrap rounded-[7px] px-3 text-sm font-bold text-ink-2 hover:text-ink">
            {t.label}
          </Link>
        ))}
      </div>
      <span aria-hidden="true" className="h-8 w-px bg-[#C9CBC4]" />
      <span aria-current="page" className="inline-flex min-h-11 items-center rounded-sm bg-ink px-4 text-sm font-bold text-lime">★ CrossFit Open</span>
    </nav>
  );
}

export default function OpenPage() {
  const { loading } = useAuth();
  if (loading) return <Loading />;
  return (
    <>
      <Navbar />
      <Suspense fallback={<Loading />}>
        <OpenLibrary />
      </Suspense>
    </>
  );
}
