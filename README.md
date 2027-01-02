# TaskFlow — Smart Task & Project Management System

TaskFlow is a project and task management web app built with **React 19**, **TanStack Start /
TanStack Router**, **TypeScript**, **Tailwind CSS v4** and **Supabase** (authentication,
Postgres with Row Level Security, storage and realtime).

## Features

- **Accounts**: email and password, 6-digit email codes (OTP), Google sign-in, password reset.
- **Dashboard**: workspace KPIs, charts and upcoming work.
- **Projects**: create and edit projects, project health, milestones.
- **Tasks**: Kanban board with drag-and-drop, sortable list view, filters, details drawer with
  subtasks and comments.
- **Calendar**: tasks by due date.
- **Reports**: charts and CSV export.
- **Reality**: track commitments, assumptions and decisions.
- **Team**: invite people by email, see pending invitations, manage roles
  (`Owner`, `Admin`, `Member`, `Viewer`; viewers are read-only).
- **Files**: upload to a private Supabase Storage bucket.
- **Assistant**: rule-based briefings computed from your workspace data. It does not call an
  AI model.
- **Notifications**: realtime in-app notifications and optional emails (Resend).
- **Settings**: light, dark or system theme and notification preferences.

## Local development

Requirements: Node.js 20.19+ or 22.12+, npm, and a Supabase project.

```bash
git clone https://github.com/JinkalTanna/TaskFlow.git
cd TaskFlow
npm install
cp .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev
```

The app runs at <http://localhost:8080>.

| Command          | Purpose                  |
| ---------------- | ------------------------ |
| `npm run dev`    | Development server       |
| `npm run build`  | Production build (Nitro) |
| `npm run lint`   | ESLint and Prettier      |
| `npm test`       | Unit and database tests  |
| `npm run format` | Format with Prettier     |

## Supabase setup

### 1. Database

Apply all migrations in `supabase/migrations`, in this order:

1. `202612130001_initial_schema.sql`
2. `202612250001_email_events.sql`
3. `202612290001_notifications_realtime_prefs.sql`
4. `202612290002_full_persistence_and_invites.sql`
5. `202701020001_security_hardening.sql` (required: tightens access rules, adds the
   commitments, assumptions and decisions tables and the private `task-files` bucket)

With the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started):

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push
```

Or run each file in the Supabase SQL Editor. Never put the `service_role` key in a `VITE_`
variable.

### 2. Authentication

In **Authentication** settings:

- Set the Site URL to your app URL and allow `<APP_URL>/auth/callback` and
  `<APP_URL>/reset-password` as redirect URLs (add the `http://localhost:8080` versions for
  development).
- Include `{{ .Token }}` in the signup, magic link and password reset email templates so
  users receive the 6-digit code.
- Enable the Google provider if you want Google sign-in.

### 3. Deadline reminders (Edge Function and cron)

```bash
supabase secrets set CRON_SECRET=<long-random-string> RESEND_API_KEY=<key> \
  EMAIL_FROM="TaskFlow <notifications@your-domain.com>" APP_URL=https://your-app.example
supabase functions deploy send-deadline-reminders
```

`supabase/config.toml` turns off JWT verification for this function only; it rejects requests
without the `CRON_SECRET`. To run it hourly, enable the `pg_cron` and `pg_net` extensions and
run this in the SQL Editor:

```sql
select cron.schedule(
  'taskflow-deadline-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-deadline-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body := '{}'::jsonb
  );
  $$
);
```

Reminders cover tasks due today or tomorrow (UTC). A failed email is retried on the next run.

## Deployment (Vercel)

Set these environment variables in the Vercel project, then deploy:

| Variable                        | Purpose                                                |
| ------------------------------- | ------------------------------------------------------ |
| `VITE_SUPABASE_URL`             | Supabase project URL                                   |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable (anon) key                                 |
| `SMTP_USER`, `SMTP_PASS`        | Gmail address and app password; used first when set    |
| `RESEND_API_KEY`                | Sends welcome, invitation, task and test emails        |
| `EMAIL_FROM`                    | Sender address, on a domain verified in Resend         |
| `APP_URL`                       | Base URL for email links (defaults to the Vercel host) |

The variable names created by Vercel's Supabase integration (`SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY` and similar) are also accepted. Without the
Resend variables the app works and emails are skipped.

## Security notes

- Data access is enforced by Row Level Security.
- Email server functions take only the session token and record ids; recipients, text and links
  come from the database and server environment. Sending is rate limited per user (in memory,
  per server instance).
- The production build sends anti-framing, `nosniff`, referrer and permissions policy headers.
