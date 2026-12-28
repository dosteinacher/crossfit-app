'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { Card, Loading, Button, ErrorMessage, SuccessMessage } from '@/components/ui';
import { format } from 'date-fns';
import TimeInput24 from '@/components/TimeInput24';

export default function PollDetailPage() {
  const router = useRouter();
  const params = useParams();
  const pollId = params.id as string;

  const [poll, setPoll] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [user, setUser] = useState<any>(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [addingOption, setAddingOption] = useState(false);
  const isNewTimeValid = /^([01]\d|2[0-3]):[0-5]\d$/.test(newTime);

  useEffect(() => {
    fetchData();
  }, [pollId]);

  const fetchData = async () => {
    try {
      // Check authentication
      const sessionResponse = await fetch('/api/auth/session');
      if (!sessionResponse.ok) {
        router.push('/login');
        return;
      }
      const sessionData = await sessionResponse.json();
      setUser(sessionData.user);

      // Fetch poll
      const pollResponse = await fetch(`/api/polls/${pollId}`);
      if (pollResponse.ok) {
        const pollData = await pollResponse.json();
        setPoll(pollData.poll);
      } else {
        setError('Poll not found');
      }
    } catch (error) {
      console.error('Fetch error:', error);
      setError('Failed to load poll');
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (optionId: number, currentlyVoted: boolean) => {
    setError('');
    try {
      if (currentlyVoted) {
        // Unvote
        await fetch('/api/polls/vote', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ poll_option_id: optionId }),
        });
      } else {
        // Vote
        await fetch('/api/polls/vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ poll_option_id: optionId }),
        });
      }
      fetchData(); // Refresh
    } catch (error) {
      setError('An error occurred. Please try again.');
    }
  };

  const handleClosePoll = async () => {
    if (!confirm('Are you sure you want to close this poll?')) return;

    try {
      const response = await fetch(`/api/polls/${pollId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'closed' }),
      });

      if (response.ok) {
        setSuccess('Poll closed successfully!');
        fetchData();
      } else {
        setError('Failed to close poll');
      }
    } catch (error) {
      setError('An error occurred. Please try again.');
    }
  };

  const handleAddOption = async () => {
    setError('');
    setSuccess('');
    if (!newDate || !newTime) {
      setError('Please pick both a date and a time');
      return;
    }
    setAddingOption(true);
    try {
      const isoDate = new Date(`${newDate}T${newTime}`).toISOString();
      const res = await fetch(`/api/polls/${pollId}/options`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: isoDate, label: newLabel.trim() || undefined }),
      });
      if (res.ok) {
        setSuccess('Date added — voters will be notified by email');
        setNewDate('');
        setNewTime('');
        setNewLabel('');
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to add date');
      }
    } catch {
      setError('Failed to add date');
    } finally {
      setAddingOption(false);
    }
  };

  const handleScheduleWorkout = (optionId: number, optionDate: string, optionLabel: string, voterIds: string[]) => {
    const params = new URLSearchParams({
      poll_option_id: optionId.toString(),
      date: optionDate,
    });
    
    if (poll.template_id) {
      params.append('template', poll.template_id.toString());
    }

    // Pass voter IDs to pre-select them
    if (voterIds && voterIds.length > 0) {
      params.append('preselect_users', voterIds.join(','));
    }

    router.push(`/workouts/create?${params}`);
  };

  if (loading) return <Loading />;

  if (!poll) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-pure-bg py-8">
          <div className="container mx-auto px-4 max-w-4xl">
            <Card className="bg-pure-surface border-gray-300">
              <p className="text-red-600">Poll not found</p>
            </Card>
          </div>
        </div>
      </>
    );
  }

  const sortedOptions = [...poll.options].sort((a, b) =>
    new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const maxVotes = Math.max(...poll.options.map((o: any) => o.vote_count), 1);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-pure-bg py-8">
        <div className="container mx-auto px-4 max-w-4xl">
          {error && <ErrorMessage message={error} />}
          {success && <SuccessMessage message={success} />}

          <Card className="bg-pure-surface border-gray-300">
            {/* Header */}
            <div className="flex justify-between items-start mb-6">
              <div>
                <h1 className="text-3xl font-bold text-pure-ink mb-2">{poll.title}</h1>
                <span
                  className={`text-sm font-medium px-3 py-1 rounded ${
                    poll.status === 'active'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-gray-100 text-pure-text-light'
                  }`}
                >
                  {poll.status}
                </span>
              </div>
              <div className="flex gap-2">
                {user?.is_admin && (
                  <Link href={`/calendar/${pollId}/edit`}>
                    <Button variant="secondary">
                      Edit Poll
                    </Button>
                  </Link>
                )}
                {user?.is_admin && poll.status === 'active' && (
                  <Button variant="secondary" onClick={handleClosePoll}>
                    Close Poll
                  </Button>
                )}
              </div>
            </div>

            {poll.description && (
              <p className="text-pure-text-light mb-4">{poll.description}</p>
            )}

            {poll.template && (
              <div className="bg-purple-100 border border-purple-300 rounded-lg p-3 mb-6">
                <p className="text-purple-700 text-sm">
                  <strong>Linked Workout:</strong> {poll.template.title}
                </p>
              </div>
            )}

            <div className="text-sm text-pure-text-light mb-6">
              Created by {poll.creator_name} on {format(new Date(poll.created_at), 'MMM d, yyyy')}
            </div>

            {/* Voting Options */}
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-pure-ink mb-4">
                {poll.status === 'active' ? 'Vote for times you can attend:' : 'Results:'}
              </h2>

              {sortedOptions.map((option: any) => (
                <div
                  key={option.id}
                  className="bg-pure-bg border border-gray-300 rounded-lg p-4 hover:border-gray-300 transition"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-bold text-pure-ink">
                          {format(new Date(option.date), 'EEEE, MMM d')} at{' '}
                          {format(new Date(option.date), 'HH:mm')}
                        </h3>
                        {option.label && (
                          <span className="text-[13px] px-2 py-1 bg-gray-100 text-pure-text-light rounded">
                            {option.label}
                          </span>
                        )}
                      </div>

                      {/* Vote Bar */}
                      <div className="mb-2">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-pure-green transition-all"
                              style={{ width: `${(option.vote_count / maxVotes) * 100}%` }}
                            />
                          </div>
                          <span className="text-sm font-bold text-pure-accent-ink">
                            {option.vote_count}
                          </span>
                        </div>
                      </div>

                      {/* Voters */}
                      {option.voters.length > 0 && (
                        <p className="text-[13px] text-pure-text-light">
                          {option.voters.join(', ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      {poll.status === 'active' && (
                        <Button
                          variant={option.user_voted ? 'secondary' : 'primary'}
                          onClick={() => handleVote(option.id, option.user_voted)}
                          className="whitespace-nowrap"
                        >
                          {option.user_voted ? '✓ Voted' : 'Vote'}
                        </Button>
                      )}
                      
                      {user?.is_admin && (
                        <Button
                          variant="secondary"
                          onClick={() => handleScheduleWorkout(option.id, option.date, option.label, option.voter_ids || [])}
                          className="whitespace-nowrap text-sm"
                        >
                          Schedule →
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add a new date — open to all logged-in users while poll is active */}
            {poll.status === 'active' && (
              <div className="mt-6 pt-6 border-t border-gray-300">
                <h3 className="text-lg font-bold text-pure-ink mb-3">Add a date</h3>
                <p className="text-sm text-pure-text-light mb-3">
                  Propose another time slot. Everyone who has voted (and the poll creator) will get an email so they can vote on it.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="px-3 py-2 bg-pure-bg border border-gray-300 text-pure-ink rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-pure-green"
                  />
                  <TimeInput24
                    value={newTime}
                    onChange={setNewTime}
                    ariaLabel="Time in 24-hour format"
                    className="px-3 py-2 bg-pure-bg border border-gray-300 text-pure-ink rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-pure-green"
                  />
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label (optional)"
                    className="px-3 py-2 bg-pure-bg border border-gray-300 text-pure-ink rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-pure-green"
                  />
                </div>
                <Button
                  onClick={handleAddOption}
                  disabled={addingOption || !newDate || !isNewTimeValid}
                >
                  {addingOption ? 'Adding…' : 'Add date & notify voters'}
                </Button>
              </div>
            )}
          </Card>

          <div className="mt-6">
            <Link href="/calendar">
              <Button variant="secondary">← Back to Calendar</Button>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
