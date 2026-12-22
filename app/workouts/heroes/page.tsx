'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { Loading } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { castToTv } from '@/lib/castToTv';
import {
  HERO_EQUIPMENT, HERO_FORMATS, HERO_LETTERS,
  filterHeroes, heroById, heroLines, heroRx, heroStamp, heroStats, heroToNotation,
  type HeroEquipment, type HeroFormat, type HeroSource, type HeroUnit, type HeroWorkout,
} from '@/lib/heroWorkouts';

// Same key as the Open library, so the kg/lb choice is shared.
const UNIT_KEY = 'pure.open.unit';

function chipClass(active: boolean) {
  return `min-h-11 shrink-0 rounded-sm border px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink/15 ${
    active ? 'border-ink bg-ink text-lime' : 'border-line bg-paper text-ink hover:bg-canvas'
  }`;
}

/** Create workout pre-fills from ?title= and ?description=, and decodes them once more itself. */
function planHref(w: HeroWorkout, unit: HeroUnit): string {
  const qs = new URLSearchParams({
    title: encodeURIComponent(w.name),
    description: encodeURIComponent(heroToNotation(w, unit)),
  });
  return `/workouts/create?${qs.toString()}`;
}

function sourceLabel(w: HeroWorkout): string {
  try {
    return new URL(w.url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

function HeroLibrary() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const stats = heroStats();

  // Filters live in the URL so a filtered view can be shared.
  const letterParam = params.get('letter');
  const letter = letterParam && HERO_LETTERS.includes(letterParam) ? letterParam : 'all';
  const query = params.get('q') || '';
  const fmtParam = params.get('format');
  const format: HeroFormat | 'all' = fmtParam && (HERO_FORMATS as string[]).includes(fmtParam) ? (fmtParam as HeroFormat) : 'all';
  const equipment = (params.get('eq') || '').split(',').filter((e): e is HeroEquipment => (HERO_EQUIPMENT as string[]).includes(e));
  const vest = params.get('vest') === '1';
  const team = params.get('team') === '1';
  const srcParam = params.get('src');
  const source: HeroSource | 'all' = srcParam === 'crossfit' || srcParam === 'tribute' ? srcParam : 'all';
  const selectedParam = params.get('w');
  const activeFilters = (query ? 1 : 0) + (format !== 'all' ? 1 : 0) + equipment.length + (vest ? 1 : 0) + (team ? 1 : 0) + (source !== 'all' ? 1 : 0);

  const [unit, setUnit] = useState<HeroUnit>('kg');
  const [searchText, setSearchText] = useState(query);
  const [showPlan, setShowPlan] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false); // phone only
  const [sheetOpen, setSheetOpen] = useState(false);     // phone only
  const [toast, setToast] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(UNIT_KEY);
      if (saved === 'kg' || saved === 'lb') setUnit(saved);
    } catch { /* storage can be unavailable */ }
  }, []);

  const chooseUnit = (next: HeroUnit) => {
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

  // Debounce the search into the URL.
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (searchText !== query) update({ q: searchText || null });
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchText, query, update]);

  const list = useMemo(
    () => filterHeroes({ letter, query, format, equipment, vest, team, source }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [letter, query, format, equipment.join(','), vest, team, source],
  );

  const selected: HeroWorkout | undefined = (selectedParam && heroById(selectedParam)) || list[0];

  useEffect(() => { setShowPlan(false); }, [selected?.id]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setSheetOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const toggleEquipment = (e: HeroEquipment) => {
    const next = equipment.includes(e) ? equipment.filter((x) => x !== e) : [...equipment, e];
    update({ eq: next.length ? next.join(',') : null });
  };

  const selectWorkout = (w: HeroWorkout) => {
    update({ w: w.id });
    setSheetOpen(true); // shown only on phones; on desktop the side panel updates
  };
  const clearFilters = () => {
    setSearchText('');
    update({ q: null, format: null, eq: null, vest: null, team: null, src: null });
  };
  const handleCast = async (w: HeroWorkout) => {
    const result = await castToTv(`heroes/${w.id}` as unknown as number);
    if (result === 'opened') {
      setToast('Use AirPlay / Screen Mirroring to send this window to the TV');
      window.setTimeout(() => setToast(''), 5000);
    }
  };

  const detail = selected && (
    <DetailPanel
      workout={selected}
      unit={unit}
      showPlan={showPlan}
      onTogglePlan={() => setShowPlan((v) => !v)}
      onCast={() => void handleCast(selected)}
    />
  );

  return (
    <main className="min-h-screen bg-canvas pb-10">
      <section className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-4 px-4 pb-6 pt-7 md:gap-6 md:pb-8 md:pt-9">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[.16em] text-lime md:text-[13px]">Box mode · Hero WODs</p>
            <h1 className="mt-2 font-display text-[56px] font-black uppercase leading-[.8] md:text-[110px]">Heroes</h1>
            <p className="mt-3 text-[12px] font-bold uppercase tracking-[.12em] text-lime md:text-[13px]">
              Since {stats.first} · {stats.official} CrossFit Hero WODs · {stats.tributes} tributes
            </p>
          </div>
          <div className="max-w-[420px] text-left md:text-right">
            <p className="text-[12px] font-bold uppercase tracking-[.14em] text-[#8A8D84] md:text-[13px]">Next Murph · Memorial Day</p>
            <p className="mt-1 font-display text-[24px] font-extrabold leading-none md:text-[30px]">Monday, May 31, 2027</p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] px-4 py-5 md:py-8">
        <nav aria-label="Workouts" className="flex flex-wrap items-center gap-3">
          <Link href="/workouts" className="inline-flex min-h-11 items-center rounded-sm border border-line bg-paper px-4 text-sm font-bold text-ink hover:bg-canvas">
            ← Workouts
          </Link>
          <Link href="/workouts/open" className="inline-flex min-h-11 items-center rounded-sm border border-ink bg-paper px-4 text-sm font-bold text-ink hover:bg-ink hover:text-lime">
            ★ CrossFit Open
          </Link>
          <span aria-current="page" className="inline-flex min-h-11 items-center rounded-sm bg-ink px-4 text-sm font-bold text-lime">★ Hero WODs</span>
        </nav>

        {/* A–Z: one scrolling row on phones, wrapped on larger screens */}
        <div className="-mx-4 mt-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:mt-5 md:flex-wrap md:overflow-visible md:px-0" role="group" aria-label="First letter">
          <button type="button" aria-pressed={letter === 'all'} onClick={() => update({ letter: null, w: null })}
            className={`${chipClass(letter === 'all')} font-display text-xl font-extrabold`}>All</button>
          {HERO_LETTERS.map((l) => (
            <button key={l} type="button" aria-pressed={letter === l} onClick={() => update({ letter: l, w: null })}
              className={`${chipClass(letter === l)} min-w-11 px-0 font-display text-xl font-extrabold`}>{l}</button>
          ))}
        </div>

        {/* Phone: search + Filters button; the full panel opens below */}
        <div className="mt-3 flex gap-2 md:hidden">
          <input type="search" value={searchText} onChange={(e) => setSearchText(e.target.value)}
            placeholder="Name or movement" aria-label="Search name or movement"
            className="min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-paper px-3 text-base text-ink placeholder:text-ink-2 focus:border-ink focus:outline-none focus:ring-[3px] focus:ring-ink/15" />
          <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((v) => !v)}
            className={chipClass(filtersOpen || activeFilters > (query ? 1 : 0))}>
            Filters{activeFilters - (query ? 1 : 0) > 0 ? ` · ${activeFilters - (query ? 1 : 0)}` : ''}
          </button>
        </div>

        <div className={`${filtersOpen ? 'flex' : 'hidden'} mt-3 flex-wrap items-end gap-x-5 gap-y-4 rounded-lg border border-line bg-paper p-4 md:mt-4 md:flex`}>
          <label className="hidden w-64 flex-col gap-1.5 md:flex">
            <span className="text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Name or movement</span>
            <input type="search" value={searchText} onChange={(e) => setSearchText(e.target.value)}
              placeholder="e.g. Murph, rope climbs"
              className="min-h-11 rounded-sm border border-line bg-paper px-3 text-base text-ink placeholder:text-ink-2 focus:border-ink focus:outline-none focus:ring-[3px] focus:ring-ink/15" />
          </label>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Format</legend>
            <div className="flex flex-wrap gap-1">
              {(['all', ...HERO_FORMATS] as const).map((f) => (
                <button key={f} type="button" aria-pressed={format === f} onClick={() => update({ format: f === 'all' ? null : f })} className={chipClass(format === f)}>
                  {f === 'all' ? 'All' : f}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Equipment</legend>
            <div className="flex flex-wrap gap-1">
              {HERO_EQUIPMENT.map((e) => (
                <button key={e} type="button" aria-pressed={equipment.includes(e)} onClick={() => toggleEquipment(e)} className={chipClass(equipment.includes(e))}>
                  {e}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Extras</legend>
            <div className="flex flex-wrap gap-1">
              <button type="button" aria-pressed={vest} onClick={() => update({ vest: vest ? null : '1' })} className={chipClass(vest)}>Weight vest</button>
              <button type="button" aria-pressed={team} onClick={() => update({ team: team ? null : '1' })} className={chipClass(team)}>Partner / team</button>
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px] font-bold uppercase tracking-[.12em] text-ink-2">Source</legend>
            <div className="flex flex-wrap gap-1">
              {([['all', 'All'], ['crossfit', 'CrossFit'], ['tribute', 'Tributes']] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={source === value} onClick={() => update({ src: value === 'all' ? null : value })} className={chipClass(source === value)}>
                  {label}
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
          {activeFilters > 0 && (
            <button type="button" onClick={clearFilters} className="min-h-11 text-sm font-bold text-ink-2 underline hover:text-ink">Clear filters</button>
          )}
        </div>

        <div className="mt-6 flex items-baseline justify-between gap-3 md:mt-7">
          <h2 className="font-display text-[34px] font-black uppercase leading-none md:text-[40px]">{letter === 'all' ? 'All heroes' : `Heroes · ${letter}`}</h2>
          <p className="text-[15px] font-semibold text-ink-2">{list.length} workout{list.length === 1 ? '' : 's'}</p>
        </div>

        <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3.5">
            {list.length === 0 && (
              <p className="rounded-lg border border-dashed border-[#9A9D94] bg-paper p-7 text-[17px] font-semibold md:col-span-2">
                No Hero WOD matches. Try another letter or remove a filter.
              </p>
            )}
            {list.map((w) => {
              const lines = heroLines(w, unit);
              const isSel = selected?.id === w.id;
              return (
                <button key={w.id} type="button" onClick={() => selectWorkout(w)} aria-pressed={isSel}
                  className={`flex flex-col gap-2 rounded-lg border-2 bg-paper p-4 text-left text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink/15 md:gap-2.5 md:p-5 ${isSel ? 'lg:border-ink' : ''} border-line hover:border-ink-2`}>
                  <div className="flex w-full items-start justify-between gap-3">
                    <span className="min-w-0 break-words font-display text-[34px] font-black uppercase leading-[.85] md:text-[44px]">{w.name}</span>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="whitespace-nowrap rounded-[3px] bg-lime px-2 font-display text-[15px] font-extrabold tracking-[.04em] md:text-[17px]">{heroStamp(w)}</span>
                      {w.vest && <span className="whitespace-nowrap rounded-[3px] border-[1.5px] border-ink px-1.5 font-display text-[14px] font-extrabold tracking-[.04em] md:text-[15px]">VEST</span>}
                      {w.team && <span className="whitespace-nowrap rounded-[3px] border-[1.5px] border-ink px-1.5 font-display text-[14px] font-extrabold tracking-[.04em] md:text-[15px]">TEAM</span>}
                      {w.source === 'tribute' && <span className="whitespace-nowrap rounded-[3px] bg-canvas px-1.5 font-display text-[14px] font-extrabold tracking-[.04em] text-ink-2 md:text-[15px]">TRIBUTE</span>}
                      {w.unverified && <span className="whitespace-nowrap rounded-[3px] border border-[#E5B800] bg-[#FFF4CC] px-1.5 text-xs font-bold">⚠ CHECK OFFICIAL</span>}
                    </div>
                  </div>
                  <div className="flex w-full flex-col gap-1">
                    {lines.slice(0, 4).map((l, i) => (
                      <span key={i} className={`text-[15px] font-semibold leading-snug md:text-base ${i > 1 ? 'hidden md:block' : ''}`}>{l}</span>
                    ))}
                    {lines.length > 4 && <span className="hidden text-sm text-ink-2 md:block">+ {lines.length - 4} more</span>}
                  </div>
                  {w.equipment.length > 0 && (
                    <div className="hidden w-full flex-wrap gap-1 border-t border-line-2 pt-2.5 md:flex">
                      {w.equipment.map((e) => <span key={e} className="rounded-[4px] bg-canvas px-2 py-0.5 text-xs font-bold tracking-[.06em] text-ink-2">{e}</span>)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop: sticky side panel */}
          {detail && <div className="hidden lg:sticky lg:top-6 lg:block">{detail}</div>}
        </div>

        <p className="mt-6 max-w-[900px] text-sm leading-relaxed text-ink-2">
          Workouts as published in CrossFit’s Hero WOD list and Hero directory; tributes are memorial workouts from other sources.
          Loads converted from lb: barbells to whole kg (155/105 lb → 70/48 kg), dumbbells to 2.5 kg, kettlebells to standard sizes, boxes to 5 cm.
          Read about each hero on <a href="https://www.crossfit.com/heroes" target="_blank" rel="noreferrer" className="underline">crossfit.com/heroes</a>.
        </p>
      </div>

      {/* Phone and tablet: the details as a bottom sheet */}
      {sheetOpen && selected && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-ink/55 lg:hidden" onClick={() => setSheetOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={`Hero WOD ${selected.name}`}
            className="max-h-[88vh] overflow-y-auto rounded-t-[22px] pb-[env(safe-area-inset-bottom)]" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="Close"
                className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[#1E1F1B] text-xl text-white">×</button>
              {detail}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-5 left-1/2 z-[60] w-[min(92vw,34rem)] -translate-x-1/2 rounded-lg bg-ink px-5 py-4 text-center text-sm font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </main>
  );
}

function DetailPanel({ workout, unit, showPlan, onTogglePlan, onCast }: {
  workout: HeroWorkout;
  unit: HeroUnit;
  showPlan: boolean;
  onTogglePlan: () => void;
  onCast: () => void;
}) {
  const rx = heroRx(workout, unit);
  const official = workout.source === 'crossfit';
  return (
    <aside className="flex flex-col gap-4 rounded-xl bg-ink p-6 text-white" aria-label={`Hero WOD ${workout.name}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 pr-12 lg:pr-0">
        <div className="min-w-0">
          <p className="text-[13px] font-bold uppercase tracking-[.14em] text-[#8A8D84]">
            {official ? 'CrossFit Hero WOD' : 'Tribute WOD'}{workout.posted ? ` · first posted ${workout.posted}` : ''}
          </p>
          <p className="mt-1.5 break-words font-display text-[60px] font-black uppercase leading-[.82] text-lime md:text-[76px]">{workout.name}</p>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded bg-lime px-2.5 py-0.5 font-display text-xl font-extrabold tracking-[.04em] text-ink">{heroStamp(workout)}</span>
      </div>
      <ul className="flex flex-col border-t-2 border-[#2A2C27]">
        {heroLines(workout, unit).map((l, i) => (
          <li key={i} className="border-b border-[#2A2C27] py-2.5 text-[18px] font-semibold leading-snug md:text-[19px]">{l}</li>
        ))}
      </ul>
      {rx.length > 0 && (
        <div className="rounded-lg border border-[#3A3C36] bg-[#1E1F1B] px-3.5 py-3">
          <p className="text-[12px] font-bold uppercase tracking-[.12em] text-[#8A8D84]">Rx</p>
          {rx.map((l, i) => <p key={i} className="mt-1 text-[16px] font-semibold leading-snug">{l}</p>)}
        </div>
      )}
      {workout.unverified && (
        <p className="rounded-lg bg-[#FFF4CC] px-3.5 py-3 text-[15px] font-semibold text-ink">
          ⚠ The order of this workout is not fully confirmed. Check the{' '}
          <a href={workout.url} target="_blank" rel="noreferrer" className="underline">official version</a> before class.
        </p>
      )}
      <a href={workout.url} target="_blank" rel="noreferrer"
        className="min-h-11 rounded-lg border border-[#3A3C36] px-3.5 py-3 text-[15px] font-bold hover:border-[#8A8D84]">
        {official ? 'In honor of a fallen hero · read the story on crossfit.com →' : `Tribute workout · source: ${sourceLabel(workout)} →`}
      </a>
      {workout.equipment.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {workout.equipment.map((e) => <span key={e} className="rounded-[4px] border border-[#3A3C36] px-2 py-0.5 text-xs font-bold tracking-[.06em] text-[#C9CBC4]">{e}</span>)}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Link href={`/workouts/heroes/${encodeURIComponent(workout.id)}/board`}
          className="flex min-h-11 items-center justify-center rounded-lg border border-[#3A3C36] text-[15px] font-bold text-white hover:border-[#8A8D84]">Board</Link>
        <button type="button" onClick={onCast}
          className="min-h-11 rounded-lg border border-[#3A3C36] text-[15px] font-bold text-white hover:border-[#8A8D84]">Cast to TV</button>
        <button type="button" onClick={onTogglePlan} aria-expanded={showPlan}
          className="col-span-2 min-h-12 rounded-lg bg-lime text-[17px] font-bold text-ink">
          {showPlan ? 'Hide class text' : 'Plan as class →'}
        </button>
      </div>
      {showPlan && (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-bold uppercase tracking-[.12em] text-[#8A8D84]">This text goes into Create workout</p>
          <pre className="whitespace-pre-wrap rounded-lg bg-paper px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">{heroToNotation(workout, unit)}</pre>
          <Link href={planHref(workout, unit)}
            className="flex min-h-12 items-center justify-center rounded-lg bg-lime text-[16px] font-bold text-ink">Open Create workout →</Link>
        </div>
      )}
    </aside>
  );
}

export default function HeroesPage() {
  const { loading } = useAuth();
  if (loading) return <Loading />;
  return (
    <>
      <Navbar />
      <Suspense fallback={<Loading />}>
        <HeroLibrary />
      </Suspense>
    </>
  );
}
