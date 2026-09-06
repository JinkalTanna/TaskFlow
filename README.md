# TaskFlow Pro — Smart Task & Project Management System

**TaskFlow Pro** is a modern, high-performance SaaS project management frontend built with **React 18**, **TanStack Start / TanStack Router**, **TypeScript**, and **Tailwind CSS**.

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

The application will be running at **http://localhost:3000** (or **http://localhost:5173**).

---

## 🛠️ Built With

- **Framework**: [TanStack Start](https://tanstack.com/start) / Vite
- **Routing**: [TanStack Router](https://tanstack.com/router) (File-based routing)
- **UI Components**: [Radix UI](https://www.radix-ui.com/) & [shadcn/ui](https://ui.shadcn.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) with Oklch & custom CSS variables
- **Charts**: [Recharts](https://recharts.org/)
- **Toasts**: [Sonner](https://sonner.emilkowal.ski/)
