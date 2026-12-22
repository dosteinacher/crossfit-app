'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import WorkoutTvBoard from '@/components/WorkoutTvBoard';
import { Loading } from '@/components/ui';
import { openById, openToNotation, type OpenUnit } from '@/lib/openWorkouts';
import type { WorkoutWithDetails } from '@/lib/types';

/**
 * Board for a CrossFit Open library workout. Renders the regular TV board from
 * static data, without saving anything. The id "open/<id>" keeps its timer
 * separate from real workouts, and the board's Exit link lands on
 * /workouts/open/<id>, which returns to the library.
 */
export default function OpenWorkoutBoardPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const open = openById(id);
  const [unit, setUnit] = useState<OpenUnit | null>(null);

  useEffect(() => {
    // Read the library's unit choice after mount (same pattern as the regular board's text size).
    const frameId = window.requestAnimationFrame(() => {
      let saved: OpenUnit = 'kg';
      try {
        const value = window.localStorage.getItem('pure.open.unit');
        if (value === 'kg' || value === 'lb') saved = value;
      } catch { /* storage can be unavailable */ }
      setUnit(saved);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  const workout = useMemo(() => {
    if (!open || !unit) return null;
    const now = new Date().toISOString();
    return {
      id: `open/${open.id}` as unknown as number,
      title: `Open ${open.id}`,
      description: openToNotation(open, unit),
      workout_type: open.format,
      date: now,
      max_participants: 0,
      created_by: 0,
      created_at: now,
      updated_at: now,
      creator_name: 'CrossFit Open',
      registered_count: 0,
      is_registered: false,
      participants: [],
      guests: [],
    } satisfies WorkoutWithDetails;
  }, [open, unit]);

  if (!open) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper p-6 text-center">
        <div>
          <p className="mb-4 text-base font-semibold text-ink-2">This Open workout does not exist.</p>
          <Link href="/workouts/open" className="inline-flex min-h-11 items-center rounded-sm bg-ink px-4 text-sm font-bold text-white">Back to the Open</Link>
        </div>
      </main>
    );
  }
  if (!workout) return <Loading />;
  return <WorkoutTvBoard workout={workout} />;
}
