// Database utility for local development (mock database)
// Production uses PostgreSQL when POSTGRES_URL / DATABASE_URL is set (see lib/db/index.ts)

import { User, Workout, Registration, Poll, PollOption, PollVote } from '../types';
import { WorkoutTemplate } from '../workout-templates';

// Use global to persist data across hot reloads in development
const globalForDb = global as typeof globalThis & {
  mockUsers?: User[];
  mockWorkouts?: Workout[];
  mockRegistrations?: Registration[];
  mockWorkoutEdits?: any[];
  mockWorkoutTemplates?: WorkoutTemplate[];
  mockPolls?: Poll[];
  mockPollOptions?: PollOption[];
  mockPollVotes?: PollVote[];
  mockAnnouncements?: any[];
  userIdCounter?: number;
  workoutIdCounter?: number;
  registrationIdCounter?: number;
  editIdCounter?: number;
  templateIdCounter?: number;
  pollIdCounter?: number;
  pollOptionIdCounter?: number;
  pollVoteIdCounter?: number;
  announcementIdCounter?: number;
};

// In-memory mock database for local development
let mockUsers = globalForDb.mockUsers || [];
let mockWorkouts = globalForDb.mockWorkouts || [];
let mockRegistrations = globalForDb.mockRegistrations || [];
let mockWorkoutEdits = globalForDb.mockWorkoutEdits || [];
let mockWorkoutTemplates = globalForDb.mockWorkoutTemplates || [];
let mockPolls = globalForDb.mockPolls || [];
let mockPollOptions = globalForDb.mockPollOptions || [];
let mockPollVotes = globalForDb.mockPollVotes || [];
let mockAnnouncements = globalForDb.mockAnnouncements || [];

let userIdCounter = globalForDb.userIdCounter || 1;
let workoutIdCounter = globalForDb.workoutIdCounter || 1;
let registrationIdCounter = globalForDb.registrationIdCounter || 1;
let editIdCounter = globalForDb.editIdCounter || 1;
let templateIdCounter = globalForDb.templateIdCounter || 1;
let pollIdCounter = globalForDb.pollIdCounter || 1;
let pollOptionIdCounter = globalForDb.pollOptionIdCounter || 1;
let pollVoteIdCounter = globalForDb.pollVoteIdCounter || 1;
let announcementIdCounter = globalForDb.announcementIdCounter || 1;

// Always persist to global (needed for serverless environments like Vercel)
globalForDb.mockUsers = mockUsers;
globalForDb.mockWorkouts = mockWorkouts;
globalForDb.mockRegistrations = mockRegistrations;
globalForDb.mockWorkoutEdits = mockWorkoutEdits;
globalForDb.mockWorkoutTemplates = mockWorkoutTemplates;
globalForDb.mockPolls = mockPolls;
globalForDb.mockPollOptions = mockPollOptions;
globalForDb.mockPollVotes = mockPollVotes;
globalForDb.mockAnnouncements = mockAnnouncements;
globalForDb.announcementIdCounter = announcementIdCounter;
globalForDb.userIdCounter = userIdCounter;
globalForDb.workoutIdCounter = workoutIdCounter;
globalForDb.registrationIdCounter = registrationIdCounter;
globalForDb.editIdCounter = editIdCounter;
globalForDb.templateIdCounter = templateIdCounter;
globalForDb.pollIdCounter = pollIdCounter;
globalForDb.pollOptionIdCounter = pollOptionIdCounter;
globalForDb.pollVoteIdCounter = pollVoteIdCounter;

export class Database {
  // User operations
  async createUser(email: string, password_hash: string, name: string, is_admin: boolean = false): Promise<User> {
    const user: User = {
      id: userIdCounter++,
      email,
      password_hash,
      name,
      is_admin,
      created_at: new Date().toISOString(),
    };
    mockUsers.push(user);
    globalForDb.userIdCounter = userIdCounter;
    return user;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return mockUsers.find((u) => u.email === email) || null;
  }

  async getUserById(id: number): Promise<User | null> {
    return mockUsers.find((u) => u.id === id) || null;
  }

  async getAllUsers(): Promise<User[]> {
    return mockUsers.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  async deleteUser(id: number): Promise<boolean> {
    const index = mockUsers.findIndex((u) => u.id === id);
    if (index === -1) return false;

    // Remove user
    mockUsers.splice(index, 1);

    // Also remove their registrations and votes
    mockRegistrations = mockRegistrations.filter((r) => r.user_id !== id);
    mockPollVotes = mockPollVotes.filter((v) => v.user_id !== id);

    return true;
  }

  async setUserAdmin(id: number, is_admin: boolean): Promise<User | null> {
    const user = mockUsers.find((u) => u.id === id);
    if (!user) return null;
    user.is_admin = is_admin;
    return user;
  }

  async updateUserPasswordHash(id: number, password_hash: string): Promise<void> {
    const user = mockUsers.find((u) => u.id === id);
    if (user) user.password_hash = password_hash;
  }

  async updateUserProfile(id: number, name: string): Promise<User | null> {
    const user = mockUsers.find((u) => u.id === id);
    if (!user) return null;
    user.name = name;
    return user;
  }

  async updateNotificationPrefs(id: number, notify_updates: boolean, notify_cancellations: boolean): Promise<void> {
    const user = mockUsers.find((u) => u.id === id);
    if (user) { user.notify_updates = notify_updates; user.notify_cancellations = notify_cancellations; }
  }

  async getOrCreateCalendarToken(id: number): Promise<string> {
    const user = mockUsers.find((u) => u.id === id);
    if (!user) throw new Error('User not found');
    if (!user.calendar_token) user.calendar_token = crypto.randomUUID();
    return user.calendar_token;
  }

  async getUserByCalendarToken(token: string): Promise<User | null> {
    return mockUsers.find((u) => u.calendar_token === token) || null;
  }

  async getUserNotificationPrefs(id: number): Promise<{ notify_updates: boolean; notify_cancellations: boolean }> {
    const user = mockUsers.find((u) => u.id === id);
    return { notify_updates: user?.notify_updates ?? true, notify_cancellations: user?.notify_cancellations ?? true };
  }

  // Workout operations
  async createWorkout(
    title: string,
    description: string,
    workout_type: string,
    date: string,
    max_participants: number,
    created_by: number
  ): Promise<Workout> {
    const workout: Workout = {
      id: workoutIdCounter++,
      title,
      description,
      workout_type,
      date,
      max_participants,
      created_by,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      result: null,
      rating: null,
    };
    mockWorkouts.push(workout);
    globalForDb.workoutIdCounter = workoutIdCounter;
    return workout;
  }

  async getWorkoutById(id: number): Promise<Workout | null> {
    return mockWorkouts.find((w) => w.id === id) || null;
  }

  async getWorkouts(filterPast: boolean = false): Promise<Workout[]> {
    const active = mockWorkouts.filter((w) => !w.deleted_at);
    if (filterPast) {
      const now = new Date().toISOString();
      return active.filter((w) => w.date >= now).sort((a, b) => a.date.localeCompare(b.date));
    }
    return active.sort((a, b) => b.date.localeCompare(a.date));
  }

  async getWorkoutsByDateRange(startDate: string, endDate: string): Promise<Workout[]> {
    const now = new Date().toISOString();
    return mockWorkouts
      .filter((w) =>
        w.date >= startDate &&
        w.date <= endDate &&
        (!w.deleted_at || w.deleted_at > now)
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  async updateWorkout(
    id: number,
    title: string,
    description: string,
    workout_type: string,
    date: string,
    max_participants: number,
    user_id: number
  ): Promise<Workout | null> {
    const workout = mockWorkouts.find((w) => w.id === id);
    if (!workout) return null;

    workout.title = title;
    workout.description = description;
    workout.workout_type = workout_type;
    workout.date = date;
    workout.max_participants = max_participants;
    workout.updated_at = new Date().toISOString();
    return workout;
  }

  async softDeleteWorkout(id: number, cancellation_reason: string = ''): Promise<boolean> {
    const workout = mockWorkouts.find((w) => w.id === id && !w.deleted_at);
    if (!workout) return false;
    workout.deleted_at = new Date().toISOString();
    workout.cancellation_reason = cancellation_reason;
    workout.sequence = (workout.sequence ?? 0) + 1;
    return true;
  }

  async deleteWorkout(id: number): Promise<boolean> {
    return this.softDeleteWorkout(id);
  }

  async updateWorkoutResultAndRating(
    workout_id: number,
    result: string | null,
    rating: number | null
  ): Promise<boolean> {
    const workout = mockWorkouts.find((w) => w.id === workout_id);
    if (!workout) return false;
    workout.result = result;
    workout.rating = rating;
    workout.updated_at = new Date().toISOString();
    return true;
  }

  // Registration operations
  async registerForWorkout(workout_id: number, user_id: number): Promise<Registration> {
    // Check if already registered
    const existing = mockRegistrations.find(
      (r) => r.workout_id === workout_id && r.user_id === user_id
    );
    if (existing) return existing;

    const registration: Registration = {
      id: registrationIdCounter++,
      workout_id,
      user_id,
      attended: false,
      registered_at: new Date().toISOString(),
    };
    mockRegistrations.push(registration);
    globalForDb.registrationIdCounter = registrationIdCounter;
    return registration;
  }

  async unregisterFromWorkout(workout_id: number, user_id: number): Promise<boolean> {
    const index = mockRegistrations.findIndex(
      (r) => r.workout_id === workout_id && r.user_id === user_id
    );
    if (index === -1) return false;
    mockRegistrations.splice(index, 1);
    return true;
  }

  async getRegistrationsForWorkout(workout_id: number): Promise<Registration[]> {
    return mockRegistrations.filter((r) => r.workout_id === workout_id);
  }

  async getRegistrationsForUser(user_id: number): Promise<Registration[]> {
    return mockRegistrations.filter((r) => r.user_id === user_id);
  }

  async markAttendance(workout_id: number, user_id: number, attended: boolean): Promise<boolean> {
    const registration = mockRegistrations.find(
      (r) => r.workout_id === workout_id && r.user_id === user_id
    );
    if (!registration) return false;
    registration.attended = attended;
    return true;
  }

  async getAllRegistrations(): Promise<Registration[]> {
    return [...mockRegistrations];
  }

  async logWorkoutEdit(workout_id: number, user_id: number): Promise<void> {
    mockWorkoutEdits.push({
      id: editIdCounter++,
      workout_id,
      user_id,
      edited_at: new Date().toISOString(),
    });
    globalForDb.editIdCounter = editIdCounter;
  }

  async getWorkoutEdits(workout_id: number): Promise<Array<{ id: number; user_id: number; editor_name: string; edited_at: string }>> {
    return mockWorkoutEdits
      .filter((e) => e.workout_id === workout_id)
      .sort((a, b) => b.edited_at.localeCompare(a.edited_at))
      .map((e) => ({
        id: e.id,
        user_id: e.user_id,
        editor_name: mockUsers.find((u) => u.id === e.user_id)?.name || 'Unknown',
        edited_at: e.edited_at,
      }));
  }

  async getAdminStats(): Promise<any> {
    const now = new Date().toISOString();
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    const totalUsers = mockUsers.length;
    const activeWorkouts = mockWorkouts.filter((w) => !w.deleted_at);
    const cancelledWorkouts = mockWorkouts.filter((w) => w.deleted_at);
    const upcomingWorkouts = activeWorkouts.filter((w) => w.date >= now);
    const thisMonthWorkouts = activeWorkouts.filter((w) => w.date >= monthStart);
    const totalRegistrations = mockRegistrations.length;
    const attendedRegistrations = mockRegistrations.filter((r) => r.attended).length;

    const memberMap = new Map<number, { name: string; total_registered: number; attended: number }>();
    for (const u of mockUsers) memberMap.set(u.id, { name: u.name, total_registered: 0, attended: 0 });
    for (const r of mockRegistrations) {
      const m = memberMap.get(r.user_id);
      if (m) { m.total_registered++; if (r.attended) m.attended++; }
    }
    const top_members = [...memberMap.entries()]
      .map(([id, m]) => ({ id, ...m }))
      .sort((a, b) => b.attended - a.attended || b.total_registered - a.total_registered)
      .slice(0, 5);

    return {
      total_users: totalUsers,
      total_workouts: activeWorkouts.length,
      cancelled_workouts: cancelledWorkouts.length,
      total_registrations: totalRegistrations,
      attended_registrations: attendedRegistrations,
      upcoming_workouts: upcomingWorkouts.length,
      workouts_this_month: thisMonthWorkouts.length,
      top_members,
    };
  }

  async getAnnouncements(activeOnly = true): Promise<any[]> {
    const list = activeOnly ? mockAnnouncements.filter((a) => a.is_active) : mockAnnouncements;
    return list
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => ({ ...a, creator_name: mockUsers.find((u) => u.id === a.created_by)?.name || 'Admin' }));
  }

  async createAnnouncement(title: string, body: string, created_by: number): Promise<any> {
    const ann = { id: announcementIdCounter++, title, body, created_by, created_at: new Date().toISOString(), is_active: true };
    mockAnnouncements.push(ann);
    globalForDb.announcementIdCounter = announcementIdCounter;
    globalForDb.mockAnnouncements = mockAnnouncements;
    return ann;
  }

  async deactivateAnnouncement(id: number): Promise<boolean> {
    const ann = mockAnnouncements.find((a) => a.id === id);
    if (!ann) return false;
    ann.is_active = false;
    return true;
  }

  async getUserStats(user_id: number): Promise<any> {
    const userRegistrations = mockRegistrations.filter((r) => r.user_id === user_id);
    
    const now = new Date().toISOString();
    
    // Count workouts user is registered for
    const workoutIds = userRegistrations.map((r) => r.workout_id);
    const userWorkouts = mockWorkouts.filter((w) => workoutIds.includes(w.id));
    const pastWorkouts = userWorkouts.filter((w) => w.date < now);
    const attendedWorkouts = userRegistrations.filter((r) => r.attended);
    
    // Count ALL upcoming workouts (not just registered ones)
    const allUpcomingWorkouts = mockWorkouts.filter((w) => w.date >= now);

    const recent_workouts = pastWorkouts
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 10)
      .map((w) => ({
        id: w.id,
        title: w.title,
        date: w.date,
        workout_type: w.workout_type,
        result: w.result ?? null,
        rating: w.rating ?? null,
        attended: userRegistrations.find((r) => r.workout_id === w.id)?.attended ?? false,
      }));

    // Monthly stats for last 6 months
    const monthMap = new Map<string, { registered: number; attended: number }>();
    for (const w of pastWorkouts) {
      const month = w.date.slice(0, 7);
      if (!monthMap.has(month)) monthMap.set(month, { registered: 0, attended: 0 });
      const m = monthMap.get(month)!;
      m.registered++;
      if (userRegistrations.find((r) => r.workout_id === w.id)?.attended) m.attended++;
    }
    const monthly_workouts = [...monthMap.entries()]
      .map(([month, v]) => ({ month, ...v }))
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);

    return {
      total_workouts: pastWorkouts.length,
      attended_workouts: attendedWorkouts.length,
      upcoming_workouts: allUpcomingWorkouts.length,
      current_streak: 0,
      recent_workouts,
      monthly_workouts,
    };
  }

  // Workout Template operations
  async createWorkoutTemplate(
    title: string,
    description: string,
    workout_type: string,
    category: 'Team of 2' | 'Team of 3' | 'Solo' | 'Custom'
  ): Promise<WorkoutTemplate> {
    const template: WorkoutTemplate = {
      id: templateIdCounter++,
      title,
      description,
      workout_type,
      category,
      created_at: new Date().toISOString(),
      times_used: 0,
    };
    mockWorkoutTemplates.push(template);
    globalForDb.templateIdCounter = templateIdCounter;
    return template;
  }

  async getWorkoutTemplates(category?: string): Promise<WorkoutTemplate[]> {
    if (category) {
      return mockWorkoutTemplates.filter((t) => t.category === category);
    }
    return mockWorkoutTemplates.sort((a, b) => b.times_used - a.times_used);
  }

  async getWorkoutTemplateById(id: number): Promise<WorkoutTemplate | null> {
    return mockWorkoutTemplates.find((t) => t.id === id) || null;
  }

  async updateWorkoutTemplate(
    id: number,
    title: string,
    description: string,
    workout_type: string,
    category: 'Team of 2' | 'Team of 3' | 'Solo' | 'Custom'
  ): Promise<WorkoutTemplate | null> {
    const template = mockWorkoutTemplates.find((t) => t.id === id);
    if (!template) return null;

    template.title = title;
    template.description = description;
    template.workout_type = workout_type;
    template.category = category;

    return template;
  }

  async incrementTemplateUsage(id: number): Promise<void> {
    const template = mockWorkoutTemplates.find((t) => t.id === id);
    if (template) {
      template.times_used++;
    }
  }

  async deleteWorkoutTemplate(id: number): Promise<boolean> {
    const index = mockWorkoutTemplates.findIndex((t) => t.id === id);
    if (index === -1) return false;
    mockWorkoutTemplates.splice(index, 1);
    return true;
  }

  async searchWorkoutTemplates(query: string): Promise<WorkoutTemplate[]> {
    const lowerQuery = query.toLowerCase();
    return mockWorkoutTemplates.filter(
      (t) =>
        t.title.toLowerCase().includes(lowerQuery) ||
        t.description.toLowerCase().includes(lowerQuery)
    );
  }

  // Poll operations
  async createPoll(
    title: string,
    description: string,
    template_id: number | null,
    created_by: number
  ): Promise<Poll> {
    const poll: Poll = {
      id: pollIdCounter++,
      title,
      description,
      template_id: template_id || undefined,
      created_by,
      status: 'active',
      created_at: new Date().toISOString(),
    };
    mockPolls.push(poll);
    globalForDb.pollIdCounter = pollIdCounter;
    return poll;
  }

  async getPollById(id: number): Promise<Poll | null> {
    return mockPolls.find((p) => p.id === id) || null;
  }

  async getPolls(status?: 'active' | 'closed'): Promise<Poll[]> {
    if (status) {
      return mockPolls.filter((p) => p.status === status).sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return mockPolls.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async updatePoll(
    id: number,
    title: string,
    description: string,
    template_id: number | null
  ): Promise<Poll | null> {
    const poll = mockPolls.find((p) => p.id === id);
    if (!poll) return null;
    poll.title = title;
    poll.description = description;
    poll.template_id = template_id || undefined;
    return poll;
  }

  async updatePollStatus(id: number, status: 'active' | 'closed'): Promise<Poll | null> {
    const poll = mockPolls.find((p) => p.id === id);
    if (!poll) return null;
    poll.status = status;
    return poll;
  }

  async deletePoll(id: number): Promise<boolean> {
    const index = mockPolls.findIndex((p) => p.id === id);
    if (index === -1) return false;
    mockPolls.splice(index, 1);
    // Also delete associated options and votes
    mockPollOptions = mockPollOptions.filter((o) => o.poll_id !== id);
    const optionIds = mockPollOptions.filter((o) => o.poll_id === id).map((o) => o.id);
    mockPollVotes = mockPollVotes.filter((v) => !optionIds.includes(v.poll_option_id));
    return true;
  }

  // Poll option operations
  async createPollOption(poll_id: number, date: string, label?: string): Promise<PollOption> {
    const option: PollOption = {
      id: pollOptionIdCounter++,
      poll_id,
      date,
      label,
      created_at: new Date().toISOString(),
    };
    mockPollOptions.push(option);
    globalForDb.pollOptionIdCounter = pollOptionIdCounter;
    return option;
  }

  async getPollOptions(poll_id: number): Promise<PollOption[]> {
    return mockPollOptions.filter((o) => o.poll_id === poll_id).sort((a, b) => a.date.localeCompare(b.date));
  }

  async deletePollOption(id: number): Promise<boolean> {
    const index = mockPollOptions.findIndex((o) => o.id === id);
    if (index === -1) return false;
    mockPollOptions.splice(index, 1);
    // Also delete associated votes
    mockPollVotes = mockPollVotes.filter((v) => v.poll_option_id !== id);
    return true;
  }

  // Poll vote operations
  async createPollVote(poll_option_id: number, user_id: number): Promise<PollVote> {
    // Check if already voted for this option
    const existing = mockPollVotes.find(
      (v) => v.poll_option_id === poll_option_id && v.user_id === user_id
    );
    if (existing) return existing;

    const vote: PollVote = {
      id: pollVoteIdCounter++,
      poll_option_id,
      user_id,
      voted_at: new Date().toISOString(),
    };
    mockPollVotes.push(vote);
    globalForDb.pollVoteIdCounter = pollVoteIdCounter;
    return vote;
  }

  async deletePollVote(poll_option_id: number, user_id: number): Promise<boolean> {
    const index = mockPollVotes.findIndex(
      (v) => v.poll_option_id === poll_option_id && v.user_id === user_id
    );
    if (index === -1) return false;
    mockPollVotes.splice(index, 1);
    return true;
  }

  async getPollVotes(poll_option_id: number): Promise<PollVote[]> {
    return mockPollVotes.filter((v) => v.poll_option_id === poll_option_id);
  }

  async getUserVotesForPoll(poll_id: number, user_id: number): Promise<number[]> {
    const options = await this.getPollOptions(poll_id);
    const optionIds = options.map((o) => o.id);
    const userVotes = mockPollVotes.filter(
      (v) => optionIds.includes(v.poll_option_id) && v.user_id === user_id
    );
    return userVotes.map((v) => v.poll_option_id);
  }
}

export const db = new Database();
