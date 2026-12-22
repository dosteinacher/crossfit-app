import { redirect } from 'next/navigation';

/** /workouts/open/24.2 (e.g. the board's Exit link) shows that workout in the library. */
export default async function OpenWorkoutRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/workouts/open?w=${encodeURIComponent(decodeURIComponent(id))}`);
}
