import { redirect } from 'next/navigation';

/** /workouts/heroes/murph (e.g. the board's Exit link) shows that workout in the library. */
export default async function HeroWorkoutRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/workouts/heroes?w=${encodeURIComponent(decodeURIComponent(id))}`);
}
