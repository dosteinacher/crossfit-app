// Postgres database adapter using Neon
import { sql } from '@vercel/postgres';
import { User, Workout, Registration, Poll, PollOption, PollVote, Guest, WorkoutPost } from '../types';
import { WorkoutTemplate } from '../workout-templates';

// Global flag to track if tables are initialized
let tablesInitialized = false;

export class PostgresDatabase {
  private async ensureTablesExist() {
    if (tablesInitialized) return;
    
    try {
      // Create users table
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          name VARCHAR(255) NOT NULL,
          is_admin BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `;

      // Create workouts table
      await sql`
        CREATE TABLE IF NOT EXISTS workouts (
          id SERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          description TEXT,
          workout_type VARCHAR(100),
          date TIMESTAMP NOT NULL,
          max_participants INTEGER DEFAULT 4,
          created_by INTEGER REFERENCES users(id),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `;

      // Add columns that may not exist in older DB instances
      const tryAlter = async (fn: () => Promise<unknown>) => {
        try { await fn(); } catch (e: any) { if (e?.code !== '42701') throw e; }
      };
      await tryAlter(() => sql`ALTER TABLE workouts ADD COLUMN result TEXT`);
      await tryAlter(() => sql`ALTER TABLE workouts ADD COLUMN rating SMALLINT`);
      await tryAlter(() => sql`ALTER TABLE workouts ADD COLUMN deleted_at TIMESTAMP NULL`);
      await tryAlter(() => sql`ALTER TABLE workouts ADD COLUMN cancellation_reason TEXT NULL`);
      await tryAlter(() => sql`ALTER TABLE workouts ADD COLUMN sequence INTEGER DEFAULT 0`);
      await tryAlter(() => sql`ALTER TABLE users ADD COLUMN notify_updates BOOLEAN DEFAULT TRUE`);
      await tryAlter(() => sql`ALTER TABLE users ADD COLUMN notify_cancellations BOOLEAN DEFAULT TRUE`);
      await tryAlter(() => sql`ALTER TABLE users ADD COLUMN calendar_token TEXT NULL`);

      // Create registrations table
      await sql`
        CREATE TABLE IF NOT EXISTS registrations (
          id SERIAL PRIMARY KEY,
          workout_id INTEGER REFERENCES workouts(id) ON DELETE CASCADE,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          attended BOOLEAN DEFAULT FALSE,
          registered_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(workout_id, user_id)
        )
      `;

      // Create workout_templates table
      await sql`
        CREATE TABLE IF NOT EXISTS workout_templates (
          id SERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          description TEXT,
          workout_type VARCHAR(100),
          category VARCHAR(50) NOT NULL,
          created_at TIMESTAMP DEFAULT NOW(),
          times_used INTEGER DEFAULT 0
        )
      `;

      // Create polls table
      await sql`
        CREATE TABLE IF NOT EXISTS polls (
          id SERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          description TEXT,
          template_id INTEGER REFERENCES workout_templates(id),
          created_by INTEGER REFERENCES users(id),
          status VARCHAR(20) DEFAULT 'active',
          created_at TIMESTAMP DEFAULT NOW()
        )
      `;

      // Create poll_options table
      await sql`
        CREATE TABLE IF NOT EXISTS poll_options (
          id SERIAL PRIMARY KEY,
          poll_id INTEGER REFERENCES polls(id) ON DELETE CASCADE,
          date TIMESTAMP NOT NULL,
          label VARCHAR(255),
          created_at TIMESTAMP DEFAULT NOW()
        )
      `;

      // Create poll_votes table
      await sql`
        CREATE TABLE IF NOT EXISTS poll_votes (
          id SERIAL PRIMARY KEY,
          poll_option_id INTEGER REFERENCES poll_options(id) ON DELETE CASCADE,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          voted_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(poll_option_id, user_id)
        )
      `;

      // Create workout_edits audit table
      await sql`
        CREATE TABLE IF NOT EXISTS workout_edits (
          id SERIAL PRIMARY KEY,
          workout_id INTEGER REFERENCES workouts(id) ON DELETE CASCADE,
          user_id INTEGER REFERENCES users(id),
          edited_at TIMESTAMP DEFAULT NOW()
        )
      `;

      // Create announcements table
      await sql`
        CREATE TABLE IF NOT EXISTS announcements (
          id SERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          body TEXT,
          created_by INTEGER REFERENCES users(id),
          created_at TIMESTAMP DEFAULT NOW(),
          is_active BOOLEAN DEFAULT TRUE
        )
      `;

      // Create workout_guests table
      await sql`
        CREATE TABLE IF NOT EXISTS workout_guests (
          id SERIAL PRIMARY KEY,
          workout_id INTEGER REFERENCES workouts(id) ON DELETE CASCADE,
          name VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `;

      // Create workout_posts table (social messages + optional photos)
      await sql`
        CREATE TABLE IF NOT EXISTS workout_posts (
          id SERIAL PRIMARY KEY,
          workout_id INTEGER REFERENCES workouts(id) ON DELETE CASCADE,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          message TEXT,
          image_url TEXT,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `;

      tablesInitialized = true;
      console.log('Database tables initialized successfully');
    } catch (error) {
      console.error('Error initializing database:', error);
      throw error;
    }
  }

  // User operations
  async createUser(email: string, password_hash: string, name: string, is_admin: boolean = false): Promise<User> {
    await this.ensureTablesExist();
    const result = await sql`
      INSERT INTO users (email, password_hash, name, is_admin)
      VALUES (${email}, ${password_hash}, ${name}, ${is_admin})
      RETURNING *
    `;
    return this.mapUser(result.rows[0]);
  }

  async getUserByEmail(email: string): Promise<User | null> {
    await this.ensureTablesExist();
    const result = await sql`
      SELECT * FROM users WHERE email = ${email}
    `;
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async getUserById(id: number): Promise<User | null> {
    const result = await sql`
      SELECT * FROM users WHERE id = ${id}
    `;
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async getAllUsers(): Promise<User[]> {
    const result = await sql`
      SELECT * FROM users ORDER BY created_at DESC
    `;
    return result.rows.map(row => this.mapUser(row));
  }

  async deleteUser(id: number): Promise<boolean> {
    const result = await sql`
      DELETE FROM users WHERE id = ${id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async setUserAdmin(id: number, is_admin: boolean): Promise<User | null> {
    const result = await sql`
      UPDATE users SET is_admin = ${is_admin} WHERE id = ${id} RETURNING *
    `;
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async updateUserPasswordHash(id: number, password_hash: string): Promise<void> {
    await sql`
      UPDATE users SET password_hash = ${password_hash} WHERE id = ${id}
    `;
  }

  async updateUserProfile(id: number, name: string): Promise<User | null> {
    const result = await sql`
      UPDATE users SET name = ${name} WHERE id = ${id} RETURNING *
    `;
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async updateNotificationPrefs(
    id: number,
    notify_updates: boolean,
    notify_cancellations: boolean
  ): Promise<void> {
    try { await sql`ALTER TABLE users ADD COLUMN notify_updates BOOLEAN DEFAULT TRUE`; }
    catch (e: any) { if (e?.code !== '42701') throw e; }
    try { await sql`ALTER TABLE users ADD COLUMN notify_cancellations BOOLEAN DEFAULT TRUE`; }
    catch (e: any) { if (e?.code !== '42701') throw e; }
    await sql`
      UPDATE users SET notify_updates = ${notify_updates}, notify_cancellations = ${notify_cancellations}
      WHERE id = ${id}
    `;
  }

  async getOrCreateCalendarToken(id: number): Promise<string> {
    try { await sql`ALTER TABLE users ADD COLUMN calendar_token TEXT NULL`; }
    catch (e: any) { if (e?.code !== '42701') throw e; }
    const existing = await sql`SELECT calendar_token FROM users WHERE id = ${id}`;
    if (existing.rows[0]?.calendar_token) return existing.rows[0].calendar_token;
    const token = crypto.randomUUID();
    await sql`UPDATE users SET calendar_token = ${token} WHERE id = ${id}`;
    return token;
  }

  async getUserByCalendarToken(token: string): Promise<User | null> {
    const result = await sql`SELECT * FROM users WHERE calendar_token = ${token}`;
    return result.rows[0] ? this.mapUser(result.rows[0]) : null;
  }

  async getUserNotificationPrefs(id: number): Promise<{ notify_updates: boolean; notify_cancellations: boolean }> {
    try { await sql`ALTER TABLE users ADD COLUMN notify_updates BOOLEAN DEFAULT TRUE`; }
    catch (e: any) { if (e?.code !== '42701') throw e; }
    try { await sql`ALTER TABLE users ADD COLUMN notify_cancellations BOOLEAN DEFAULT TRUE`; }
    catch (e: any) { if (e?.code !== '42701') throw e; }
    const result = await sql`SELECT notify_updates, notify_cancellations FROM users WHERE id = ${id}`;
    const row = result.rows[0];
    return {
      notify_updates: row?.notify_updates ?? true,
      notify_cancellations: row?.notify_cancellations ?? true,
    };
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
    const result = await sql`
      INSERT INTO workouts (title, description, workout_type, date, max_participants, created_by)
      VALUES (${title}, ${description}, ${workout_type}, ${date}, ${max_participants}, ${created_by})
      RETURNING *
    `;
    return this.mapWorkout(result.rows[0]);
  }

  async getWorkoutById(id: number): Promise<Workout | null> {
    const result = await sql`
      SELECT * FROM workouts WHERE id = ${id}
    `;
    return result.rows[0] ? this.mapWorkout(result.rows[0]) : null;
  }

  async getWorkouts(filterPast: boolean = false): Promise<Workout[]> {
    await this.ensureTablesExist();
    let result;
    if (filterPast) {
      result = await sql`
        SELECT * FROM workouts
        WHERE date >= NOW() AND (deleted_at IS NULL OR deleted_at > NOW())
        ORDER BY date ASC
      `;
    } else {
      result = await sql`
        SELECT * FROM workouts
        WHERE (deleted_at IS NULL OR deleted_at > NOW())
        ORDER BY date DESC
      `;
    }
    return result.rows.map(row => this.mapWorkout(row));
  }

  async getWorkoutsByDateRange(startDate: string, endDate: string): Promise<Workout[]> {
    const result = await sql`
      SELECT * FROM workouts 
      WHERE date >= ${startDate} AND date <= ${endDate}
        AND (deleted_at IS NULL OR deleted_at > NOW())
      ORDER BY date ASC
    `;
    return result.rows.map(row => this.mapWorkout(row));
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
    const result = await sql`
      UPDATE workouts 
      SET title = ${title}, 
          description = ${description}, 
          workout_type = ${workout_type}, 
          date = ${date}, 
          max_participants = ${max_participants},
          updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;
    return result.rows[0] ? this.mapWorkout(result.rows[0]) : null;
  }

  async softDeleteWorkout(id: number, cancellation_reason: string = ''): Promise<boolean> {
    // Migrate: add deleted_at and cancellation_reason columns if they don't exist
    try {
      await sql`ALTER TABLE workouts ADD COLUMN deleted_at TIMESTAMP NULL`;
    } catch (e: any) { if (e?.code !== '42701') throw e; }
    try {
      await sql`ALTER TABLE workouts ADD COLUMN cancellation_reason TEXT NULL`;
    } catch (e: any) { if (e?.code !== '42701') throw e; }
    try {
      await sql`ALTER TABLE workouts ADD COLUMN sequence INTEGER DEFAULT 0`;
    } catch (e: any) { if (e?.code !== '42701') throw e; }

    const result = await sql`
      UPDATE workouts
      SET deleted_at = NOW(),
          cancellation_reason = ${cancellation_reason},
          sequence = COALESCE(sequence, 0) + 1,
          updated_at = NOW()
      WHERE id = ${id} AND deleted_at IS NULL
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async deleteWorkout(id: number): Promise<boolean> {
    return this.softDeleteWorkout(id);
  }

  async updateWorkoutResultAndRating(
    workout_id: number,
    result: string | null,
    rating: number | null
  ): Promise<boolean> {
    await this.ensureTablesExist();
    const resultQuery = await sql`
      UPDATE workouts
      SET result = ${result}, rating = ${rating}, updated_at = NOW()
      WHERE id = ${workout_id}
    `;
    return resultQuery.rowCount ? resultQuery.rowCount > 0 : false;
  }

  // Registration operations
  async registerForWorkout(workout_id: number, user_id: number): Promise<Registration> {
    const result = await sql`
      INSERT INTO registrations (workout_id, user_id)
      VALUES (${workout_id}, ${user_id})
      ON CONFLICT (workout_id, user_id) DO UPDATE SET workout_id = ${workout_id}
      RETURNING *
    `;
    return this.mapRegistration(result.rows[0]);
  }

  async unregisterFromWorkout(workout_id: number, user_id: number): Promise<boolean> {
    const result = await sql`
      DELETE FROM registrations 
      WHERE workout_id = ${workout_id} AND user_id = ${user_id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getRegistrationsForWorkout(workout_id: number): Promise<Registration[]> {
    const result = await sql`
      SELECT * FROM registrations WHERE workout_id = ${workout_id}
    `;
    return result.rows.map(row => this.mapRegistration(row));
  }

  async getRegistrationsForUser(user_id: number): Promise<Registration[]> {
    const result = await sql`
      SELECT * FROM registrations WHERE user_id = ${user_id}
    `;
    return result.rows.map(row => this.mapRegistration(row));
  }

  async markAttendance(workout_id: number, user_id: number, attended: boolean): Promise<boolean> {
    const result = await sql`
      UPDATE registrations 
      SET attended = ${attended}
      WHERE workout_id = ${workout_id} AND user_id = ${user_id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getAllRegistrations(): Promise<Registration[]> {
    const result = await sql`SELECT * FROM registrations`;
    return result.rows.map(row => this.mapRegistration(row));
  }

  async logWorkoutEdit(workout_id: number, user_id: number): Promise<void> {
    await sql`INSERT INTO workout_edits (workout_id, user_id) VALUES (${workout_id}, ${user_id})`;
  }

  async getWorkoutEdits(workout_id: number): Promise<Array<{ id: number; user_id: number; editor_name: string; edited_at: string }>> {
    const result = await sql`
      SELECT we.id, we.user_id, u.name AS editor_name, we.edited_at
      FROM workout_edits we
      JOIN users u ON we.user_id = u.id
      WHERE we.workout_id = ${workout_id}
      ORDER BY we.edited_at DESC
    `;
    return result.rows.map(r => ({
      id: r.id,
      user_id: r.user_id,
      editor_name: r.editor_name,
      edited_at: r.edited_at instanceof Date ? r.edited_at.toISOString() : r.edited_at,
    }));
  }

  async getAdminStats(): Promise<any> {
    await this.ensureTablesExist();
    const stats = await sql`
      SELECT
        (SELECT COUNT(*) FROM users)::int AS total_users,
        (SELECT COUNT(*) FROM workouts WHERE deleted_at IS NULL)::int AS total_workouts,
        (SELECT COUNT(*) FROM workouts WHERE deleted_at IS NOT NULL)::int AS cancelled_workouts,
        (SELECT COUNT(*) FROM registrations)::int AS total_registrations,
        (SELECT COUNT(*) FROM registrations WHERE attended = true)::int AS attended_registrations,
        (SELECT COUNT(*) FROM workouts WHERE date >= NOW() AND deleted_at IS NULL)::int AS upcoming_workouts,
        (SELECT COUNT(*) FROM workouts WHERE date >= DATE_TRUNC('month', NOW()) AND deleted_at IS NULL)::int AS workouts_this_month
    `;
    const top = await sql`
      SELECT u.id, u.name,
        COUNT(r.id)::int AS total_registered,
        COUNT(CASE WHEN r.attended THEN 1 END)::int AS attended
      FROM users u
      LEFT JOIN registrations r ON u.id = r.user_id
      GROUP BY u.id, u.name
      ORDER BY attended DESC, total_registered DESC
      LIMIT 5
    `;
    return { ...stats.rows[0], top_members: top.rows };
  }

  async getUserStats(user_id: number): Promise<any> {
    await this.ensureTablesExist();
    const result = await sql`
      SELECT
        COUNT(DISTINCT CASE WHEN w.date < NOW() AND (w.deleted_at IS NULL OR w.deleted_at > NOW()) THEN r.workout_id END) as total_workouts,
        COUNT(DISTINCT CASE WHEN r.attended = true THEN r.workout_id END) as attended_workouts,
        COUNT(DISTINCT CASE WHEN w.date >= NOW() AND (w.deleted_at IS NULL OR w.deleted_at > NOW()) THEN w.id END) as upcoming_workouts
      FROM registrations r
      JOIN workouts w ON r.workout_id = w.id
      WHERE r.user_id = ${user_id}
    `;

    const recent = await sql`
      SELECT w.id, w.title, w.date, w.workout_type, w.result, w.rating, r.attended
      FROM registrations r
      JOIN workouts w ON r.workout_id = w.id
      WHERE r.user_id = ${user_id}
        AND w.date < NOW()
        AND (w.deleted_at IS NULL OR w.deleted_at > NOW())
      ORDER BY w.date DESC
      LIMIT 10
    `;

    const monthly = await sql`
      SELECT
        TO_CHAR(DATE_TRUNC('month', w.date), 'YYYY-MM') AS month,
        COUNT(r.id)::int AS registered,
        COUNT(CASE WHEN r.attended THEN 1 END)::int AS attended
      FROM registrations r
      JOIN workouts w ON r.workout_id = w.id
      WHERE r.user_id = ${user_id}
        AND w.date >= DATE_TRUNC('month', NOW()) - INTERVAL '5 months'
        AND w.date < NOW()
        AND (w.deleted_at IS NULL OR w.deleted_at > NOW())
      GROUP BY DATE_TRUNC('month', w.date)
      ORDER BY DATE_TRUNC('month', w.date) ASC
    `;

    const stats = result.rows[0];
    return {
      total_workouts: parseInt(stats.total_workouts || '0'),
      attended_workouts: parseInt(stats.attended_workouts || '0'),
      upcoming_workouts: parseInt(stats.upcoming_workouts || '0'),
      current_streak: 0,
      recent_workouts: recent.rows,
      monthly_workouts: monthly.rows,
    };
  }

  // Announcement operations
  async getAnnouncements(activeOnly = true): Promise<any[]> {
    await this.ensureTablesExist();
    const result = activeOnly
      ? await sql`SELECT a.*, u.name AS creator_name FROM announcements a JOIN users u ON a.created_by = u.id WHERE a.is_active = TRUE ORDER BY a.created_at DESC`
      : await sql`SELECT a.*, u.name AS creator_name FROM announcements a JOIN users u ON a.created_by = u.id ORDER BY a.created_at DESC`;
    return result.rows.map((r) => ({
      ...r,
      created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    }));
  }

  async createAnnouncement(title: string, body: string, created_by: number): Promise<any> {
    const result = await sql`
      INSERT INTO announcements (title, body, created_by) VALUES (${title}, ${body}, ${created_by}) RETURNING *
    `;
    return result.rows[0];
  }

  async deactivateAnnouncement(id: number): Promise<boolean> {
    const result = await sql`UPDATE announcements SET is_active = FALSE WHERE id = ${id}`;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Workout Template operations
  async createWorkoutTemplate(
    title: string,
    description: string,
    workout_type: string,
    category: 'Team of 2' | 'Team of 3' | 'Solo' | 'Custom'
  ): Promise<WorkoutTemplate> {
    const result = await sql`
      INSERT INTO workout_templates (title, description, workout_type, category)
      VALUES (${title}, ${description}, ${workout_type}, ${category})
      RETURNING *
    `;
    return this.mapWorkoutTemplate(result.rows[0]);
  }

  async getWorkoutTemplates(category?: string): Promise<WorkoutTemplate[]> {
    let result;
    if (category) {
      result = await sql`
        SELECT * FROM workout_templates 
        WHERE category = ${category}
        ORDER BY times_used DESC
      `;
    } else {
      result = await sql`
        SELECT * FROM workout_templates 
        ORDER BY times_used DESC
      `;
    }
    return result.rows.map(row => this.mapWorkoutTemplate(row));
  }

  async getWorkoutTemplateById(id: number): Promise<WorkoutTemplate | null> {
    const result = await sql`
      SELECT * FROM workout_templates WHERE id = ${id}
    `;
    return result.rows[0] ? this.mapWorkoutTemplate(result.rows[0]) : null;
  }

  async updateWorkoutTemplate(
    id: number,
    title: string,
    description: string,
    workout_type: string,
    category: 'Team of 2' | 'Team of 3' | 'Solo' | 'Custom'
  ): Promise<WorkoutTemplate | null> {
    const result = await sql`
      UPDATE workout_templates 
      SET title = ${title}, 
          description = ${description}, 
          workout_type = ${workout_type}, 
          category = ${category}
      WHERE id = ${id}
      RETURNING *
    `;
    return result.rows[0] ? this.mapWorkoutTemplate(result.rows[0]) : null;
  }

  async incrementTemplateUsage(id: number): Promise<void> {
    await sql`
      UPDATE workout_templates 
      SET times_used = times_used + 1
      WHERE id = ${id}
    `;
  }

  async deleteWorkoutTemplate(id: number): Promise<boolean> {
    const result = await sql`
      DELETE FROM workout_templates WHERE id = ${id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async searchWorkoutTemplates(query: string): Promise<WorkoutTemplate[]> {
    const result = await sql`
      SELECT * FROM workout_templates 
      WHERE title ILIKE ${'%' + query + '%'} OR description ILIKE ${'%' + query + '%'}
      ORDER BY times_used DESC
    `;
    return result.rows.map(row => this.mapWorkoutTemplate(row));
  }

  // Poll operations
  async createPoll(
    title: string,
    description: string,
    template_id: number | null,
    created_by: number
  ): Promise<Poll> {
    const result = await sql`
      INSERT INTO polls (title, description, template_id, created_by)
      VALUES (${title}, ${description}, ${template_id}, ${created_by})
      RETURNING *
    `;
    return this.mapPoll(result.rows[0]);
  }

  async getPollById(id: number): Promise<Poll | null> {
    const result = await sql`
      SELECT * FROM polls WHERE id = ${id}
    `;
    return result.rows[0] ? this.mapPoll(result.rows[0]) : null;
  }

  async getPolls(status?: 'active' | 'closed'): Promise<Poll[]> {
    let result;
    if (status) {
      result = await sql`
        SELECT * FROM polls 
        WHERE status = ${status}
        ORDER BY created_at DESC
      `;
    } else {
      result = await sql`
        SELECT * FROM polls 
        ORDER BY created_at DESC
      `;
    }
    return result.rows.map(row => this.mapPoll(row));
  }

  async updatePoll(
    id: number,
    title: string,
    description: string,
    template_id: number | null
  ): Promise<Poll | null> {
    const result = await sql`
      UPDATE polls 
      SET title = ${title}, 
          description = ${description}, 
          template_id = ${template_id}
      WHERE id = ${id}
      RETURNING *
    `;
    return result.rows[0] ? this.mapPoll(result.rows[0]) : null;
  }

  async updatePollStatus(id: number, status: 'active' | 'closed'): Promise<Poll | null> {
    const result = await sql`
      UPDATE polls 
      SET status = ${status}
      WHERE id = ${id}
      RETURNING *
    `;
    return result.rows[0] ? this.mapPoll(result.rows[0]) : null;
  }

  async deletePoll(id: number): Promise<boolean> {
    const result = await sql`
      DELETE FROM polls WHERE id = ${id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Poll option operations
  async createPollOption(poll_id: number, date: string, label?: string): Promise<PollOption> {
    const result = await sql`
      INSERT INTO poll_options (poll_id, date, label)
      VALUES (${poll_id}, ${date}, ${label || null})
      RETURNING *
    `;
    return this.mapPollOption(result.rows[0]);
  }

  async getPollOptions(poll_id: number): Promise<PollOption[]> {
    const result = await sql`
      SELECT * FROM poll_options 
      WHERE poll_id = ${poll_id}
      ORDER BY date ASC
    `;
    return result.rows.map(row => this.mapPollOption(row));
  }

  async deletePollOption(id: number): Promise<boolean> {
    const result = await sql`
      DELETE FROM poll_options WHERE id = ${id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Poll vote operations
  async createPollVote(poll_option_id: number, user_id: number): Promise<PollVote> {
    const result = await sql`
      INSERT INTO poll_votes (poll_option_id, user_id)
      VALUES (${poll_option_id}, ${user_id})
      ON CONFLICT (poll_option_id, user_id) DO UPDATE SET poll_option_id = ${poll_option_id}
      RETURNING *
    `;
    return this.mapPollVote(result.rows[0]);
  }

  async deletePollVote(poll_option_id: number, user_id: number): Promise<boolean> {
    const result = await sql`
      DELETE FROM poll_votes 
      WHERE poll_option_id = ${poll_option_id} AND user_id = ${user_id}
    `;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getPollVotes(poll_option_id: number): Promise<PollVote[]> {
    const result = await sql`
      SELECT * FROM poll_votes WHERE poll_option_id = ${poll_option_id}
    `;
    return result.rows.map(row => this.mapPollVote(row));
  }

  async getUserVotesForPoll(poll_id: number, user_id: number): Promise<number[]> {
    const result = await sql`
      SELECT pv.poll_option_id
      FROM poll_votes pv
      JOIN poll_options po ON pv.poll_option_id = po.id
      WHERE po.poll_id = ${poll_id} AND pv.user_id = ${user_id}
    `;
    return result.rows.map(row => row.poll_option_id);
  }

  async getDistinctVotersForPoll(poll_id: number): Promise<number[]> {
    const result = await sql`
      SELECT DISTINCT pv.user_id
      FROM poll_votes pv
      JOIN poll_options po ON pv.poll_option_id = po.id
      WHERE po.poll_id = ${poll_id}
    `;
    return result.rows.map(row => row.user_id);
  }

  // Mapping functions to convert DB rows to typed objects
  private mapUser(row: any): User {
    return {
      id: row.id,
      email: row.email,
      password_hash: row.password_hash,
      name: row.name,
      is_admin: row.is_admin,
      created_at: row.created_at.toISOString(),
      notify_updates: row.notify_updates ?? true,
      notify_cancellations: row.notify_cancellations ?? true,
      calendar_token: row.calendar_token ?? null,
    };
  }

  // Guest operations
  async addGuest(workout_id: number, name: string): Promise<Guest> {
    await this.ensureTablesExist();
    const result = await sql`
      INSERT INTO workout_guests (workout_id, name) VALUES (${workout_id}, ${name}) RETURNING *
    `;
    return this.mapGuest(result.rows[0]);
  }

  async getGuestsForWorkout(workout_id: number): Promise<Guest[]> {
    await this.ensureTablesExist();
    const result = await sql`
      SELECT * FROM workout_guests WHERE workout_id = ${workout_id} ORDER BY created_at ASC
    `;
    return result.rows.map((r) => this.mapGuest(r));
  }

  async deleteGuest(id: number): Promise<boolean> {
    await this.ensureTablesExist();
    const result = await sql`DELETE FROM workout_guests WHERE id = ${id}`;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getAllGuests(): Promise<Guest[]> {
    await this.ensureTablesExist();
    const result = await sql`SELECT * FROM workout_guests ORDER BY created_at ASC`;
    return result.rows.map((r) => this.mapGuest(r));
  }

  // Workout post operations
  async createWorkoutPost(workout_id: number, user_id: number, message: string, image_url: string | null): Promise<WorkoutPost> {
    await this.ensureTablesExist();
    const result = await sql`
      INSERT INTO workout_posts (workout_id, user_id, message, image_url)
      VALUES (${workout_id}, ${user_id}, ${message}, ${image_url})
      RETURNING *
    `;
    return this.mapWorkoutPost(result.rows[0]);
  }

  async getWorkoutPosts(workout_id: number): Promise<Array<WorkoutPost & { user_name: string }>> {
    await this.ensureTablesExist();
    const result = await sql`
      SELECT p.*, u.name AS user_name
      FROM workout_posts p
      LEFT JOIN users u ON p.user_id = u.id
      WHERE p.workout_id = ${workout_id}
      ORDER BY p.created_at DESC
    `;
    return result.rows.map((r) => ({ ...this.mapWorkoutPost(r), user_name: r.user_name || 'Unknown' }));
  }

  async getWorkoutPostById(id: number): Promise<WorkoutPost | null> {
    await this.ensureTablesExist();
    const result = await sql`SELECT * FROM workout_posts WHERE id = ${id}`;
    return result.rows[0] ? this.mapWorkoutPost(result.rows[0]) : null;
  }

  async deleteWorkoutPost(id: number): Promise<boolean> {
    await this.ensureTablesExist();
    const result = await sql`DELETE FROM workout_posts WHERE id = ${id}`;
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getExpiredWorkoutPosts(olderThanDays: number): Promise<WorkoutPost[]> {
    await this.ensureTablesExist();
    const result = await sql`
      SELECT * FROM workout_posts
      WHERE created_at < NOW() - (${olderThanDays} || ' days')::interval
        AND image_url IS NOT NULL
    `;
    return result.rows.map((r) => this.mapWorkoutPost(r));
  }

  async deleteExpiredWorkoutPosts(olderThanDays: number): Promise<number> {
    await this.ensureTablesExist();
    const result = await sql`
      DELETE FROM workout_posts
      WHERE created_at < NOW() - (${olderThanDays} || ' days')::interval
    `;
    return result.rowCount || 0;
  }

  private mapWorkoutPost(row: any): WorkoutPost {
    return {
      id: row.id,
      workout_id: row.workout_id,
      user_id: row.user_id,
      message: row.message ?? '',
      image_url: row.image_url ?? null,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    };
  }

  private mapGuest(row: any): Guest {
    return {
      id: row.id,
      workout_id: row.workout_id,
      name: row.name,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    };
  }

  private mapWorkout(row: any): Workout {
    const toIso = (v: any) => (v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : new Date(v).toISOString());
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      workout_type: row.workout_type,
      date: toIso(row.date),
      max_participants: row.max_participants,
      created_by: row.created_by,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      result: row.result ?? null,
      rating: row.rating != null ? row.rating : null,
      deleted_at: row.deleted_at ? toIso(row.deleted_at) : null,
      cancellation_reason: row.cancellation_reason ?? null,
      sequence: row.sequence ?? 0,
    };
  }

  private mapRegistration(row: any): Registration {
    return {
      id: row.id,
      workout_id: row.workout_id,
      user_id: row.user_id,
      attended: row.attended,
      registered_at: row.registered_at.toISOString(),
    };
  }

  private mapWorkoutTemplate(row: any): WorkoutTemplate {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      workout_type: row.workout_type,
      category: row.category,
      created_at: row.created_at.toISOString(),
      times_used: row.times_used,
    };
  }

  private mapPoll(row: any): Poll {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      template_id: row.template_id,
      created_by: row.created_by,
      status: row.status,
      created_at: row.created_at.toISOString(),
    };
  }

  private mapPollOption(row: any): PollOption {
    return {
      id: row.id,
      poll_id: row.poll_id,
      date: row.date.toISOString(),
      label: row.label,
      created_at: row.created_at.toISOString(),
    };
  }

  private mapPollVote(row: any): PollVote {
    return {
      id: row.id,
      poll_option_id: row.poll_option_id,
      user_id: row.user_id,
      voted_at: row.voted_at.toISOString(),
    };
  }
}

export const db = new PostgresDatabase();
