import { db } from '@/lib/db';
import { format } from 'date-fns';
import { Metadata } from 'next';
import Image from 'next/image';
import WorkoutFormatStamps from '@/components/WorkoutFormatStamps';
import { Workout } from '@/lib/types';

// Refresh the public schedule regularly without requiring a TV-specific reload.
export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Workout of the Day - PURE',
  description: "Today's workouts at PURE.",
};

async function getWorkoutsForToday() {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const startDate = startOfDay.toISOString();
  const endDate = endOfDay.toISOString();

  // Fetch workouts for today
  const workouts = await db.getWorkoutsByDateRange(startDate, endDate);

  // Enrich workouts with creator info and registration counts
  const enrichedWorkouts = await Promise.all(
    workouts.map(async (workout: Workout) => {
      const creator = await db.getUserById(workout.created_by);
      const registrations = await db.getRegistrationsForWorkout(workout.id);

      return {
        ...workout,
        creator_name: creator?.name || 'Unknown',
        registered_count: registrations.length,
      };
    })
  );

  return enrichedWorkouts;
}

export default async function WODPage() {
  const workouts = await getWorkoutsForToday();

  return (
    <div className="min-h-screen bg-pure-bg px-4 py-8 text-ink">
      {/* Header */}
      <header className="mx-auto mb-8 max-w-4xl">
        <div className="mb-6 flex items-center gap-4">
          <Image
            src="/go-pure-logo-dark.png"
            alt="PURE"
            width={140}
            height={40}
            className="h-9 w-auto max-h-9 shrink-0 object-contain object-left"
            priority
          />
          <span className="rounded-full bg-lime px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink">
            Today at PURE
          </span>
        </div>
        <h1 className="font-display text-4xl font-extrabold text-ink sm:text-5xl">
          Workout of the Day
        </h1>
        <p className="mt-2 text-base text-ink-2">
          {format(new Date(), 'EEEE, MMMM d')}
        </p>
        <div className="mt-6 h-px bg-line-2" />
      </header>

      {/* Workouts */}
      <main className="mx-auto max-w-4xl space-y-4">
        {workouts.length === 0 ? (
          <div className="rounded-lg border border-line bg-paper p-8 text-center">
            <h2 className="mb-3 font-display text-2xl font-extrabold text-ink">
              No Workouts Scheduled
            </h2>
            <p className="text-base text-ink-2">
              Check back tomorrow for the next workout!
            </p>
          </div>
        ) : (
          workouts.map((workout, index) => {
            const workoutDate = new Date(workout.date);
            const now = new Date();
            
            return (
              <div
                key={workout.id}
                className="rounded-lg border border-line bg-paper p-5 shadow-sm sm:p-6"
              >
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <div className="shrink-0 rounded-sm bg-lime px-2.5 py-1 text-sm font-extrabold uppercase tracking-wide text-ink">
                    #{index + 1}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
                    {workout.workout_type.toLowerCase() !== 'general' && (
                      <span className="shrink-0 rounded-sm border border-line bg-canvas px-3 py-1 text-xs font-bold uppercase tracking-wide text-ink-2">
                        {workout.workout_type}
                      </span>
                    )}
                    <time
                      dateTime={workoutDate.toISOString()}
                      className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-ink-2"
                    >
                      {format(workoutDate, 'h:mm a')}
                    </time>
                    <h2 className="min-w-0 flex-1 font-display text-2xl font-extrabold text-ink">
                      {workout.title}
                    </h2>
                  </div>
                </div>

                <WorkoutFormatStamps
                  title={workout.title}
                  description={workout.description || ''}
                  showScoreboard
                />

                {workout.description && (
                  <div className="mt-4 rounded-lg border border-line-2 bg-canvas p-4">
                    <h3 className="mb-3 font-display text-sm font-extrabold uppercase tracking-wider text-ink-2">
                      Description
                    </h3>
                    <p className="whitespace-pre-wrap text-base leading-relaxed text-ink">
                      {workout.description}
                    </p>
                  </div>
                )}

                {/* Workout footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line-2 pt-4">
                  <p className="text-sm text-ink-2">
                    Created by <span className="font-bold text-ink">{workout.creator_name}</span>
                  </p>
                  <span className="text-sm text-ink-2">
                    {workout.registered_count}/{workout.max_participants} participants
                  </span>
                  {workoutDate < now ? (
                    <span className="rounded-full bg-canvas px-3 py-1 text-xs font-bold uppercase tracking-wide text-ink-2">
                      Completed
                    </span>
                  ) : workoutDate > now ? (
                    <span className="rounded-full bg-lime px-3 py-1 text-xs font-bold uppercase tracking-wide text-ink">
                      Upcoming
                    </span>
                  ) : (
                    <span className="rounded-full bg-ink px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                      In Progress
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </main>

      {/* Footer */}
      <div className="mx-auto mt-10 flex max-w-4xl flex-wrap items-center justify-center gap-3">
        <a
          href="/api/workouts/today"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block rounded-sm border border-line bg-paper px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-ink hover:bg-canvas"
        >
          Today&apos;s workouts JSON
        </a>
        <a
          href="https://go-pure.ch/login"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block rounded-sm border border-line bg-paper px-5 py-3 transition-colors hover:border-ink hover:bg-canvas"
        >
          <span className="text-sm font-bold text-ink">go-pure.ch login</span>
        </a>
      </div>
    </div>
  );
}
