# TaskFlow — Smart Task & Project Management System

**TaskFlow** is a modern, high-performance SaaS project management frontend built with **React 18**, **TanStack Start / TanStack Router**, **TypeScript**, and **Tailwind CSS**.

It features the signature **"Sunlit Amber"** design system — warm cream backgrounds, rich typography, and amber accents for a focused, calm working experience.

---

## ✨ Features

- **Dashboard**: High-level KPIs, sprint completion chart, upcoming due tasks, urgent blocker list, quick actions.
- **Projects**: Board & List views, project health indicators (`on_track`, `at_risk`, `critical`), milestone tracking.
- **Tasks**: Dual view (Kanban Board with drag-and-drop & Table/List with sorting/filtering by status/priority/assignee), inline creation, details drawer with subtasks and activity logs.
- **Calendar**: Month grid & List views with task due-date overlays.
- **Team**: Member cards, presence dots, role badges (`Owner`, `Admin`, `Member`, `Viewer`), workload distribution indicators.
- **Files**: File repository with drop-zone file upload, type icons, download simulation, size limit validation.
- **AI Assistant**: Conversational assistant modal for sprint analysis, blocker identification, and quick-task creation.
- **Notifications**: Unread / Read grouped lists with mark-all-as-read and direct link to tasks.
- **Profile & Settings**: Theme switching (Light / Dark / System), density toggles, notification preferences, security sessions.
- **Authentication Pages**: Built-in split-screen Sign In, Register with real-time password strength, and Forgot Password flow.

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: `v18.0.0` or higher
- **npm**: `v9.0.0` or higher (or `bun` / `pnpm`)

### Installation & Local Development

```bash
# Clone the repository
git clone https://github.com/JinkalTanna/TaskFlow.git
cd TaskFlow

# Install dependencies
npm install

# Start the dev server
npm run dev
```

The application will be running at **http://localhost:8081/** (or **http://192.168.29.28:8081/**).

### Production backend (Supabase)

TaskFlow now includes a production-ready Supabase schema for multi-tenant workspaces,
authentication, projects, tasks, comments, subtasks, and file metadata. The UI remains in
demo mode until it is configured.

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Fill in the project URL and publishable/anon key; never put a `service_role` key in a Vite variable.
3. Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), link the project, and run `supabase db push` to apply `supabase/migrations/202612130001_initial_schema.sql`.
4. Create a private `task-files` storage bucket and add storage policies before enabling uploads.

The schema enables Row Level Security. Workspace members can only access data from workspaces
they belong to; only Owners and Admins can manage memberships.

### Self-contained local backend

For a local full-stack development setup, no cloud account is required. In one terminal run
`npm run dev:api`; in another run `npm run dev`. The API uses a SQLite database at
`backend/data/taskflow.db`, registers users, creates an owner workspace automatically, issues
signed tokens, and provides authenticated project/task endpoints. Set a strong `JWT_SECRET`
before exposing the API outside your computer.

---

## 🛠️ Built With

- **Framework**: [TanStack Start](https://tanstack.com/start) / Vite
- **Routing**: [TanStack Router](https://tanstack.com/router) (File-based routing)
- **UI Components**: [Radix UI](https://www.radix-ui.com/) & [shadcn/ui](https://ui.shadcn.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) with Oklch & custom CSS variables
- **Charts**: [Recharts](https://recharts.org/)
- **Toasts**: [Sonner](https://sonner.emilkowal.ski/)
