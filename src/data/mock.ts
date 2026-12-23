import { addDays, format, startOfDay, subDays, subHours } from "date-fns";
import type {
  Activity,
  AppNotification,
  Project,
  SavedView,
  Task,
  TaskFile,
  TaskTemplate,
  User,
  Workspace,
} from "./types";

const base = startOfDay(new Date());
const day = (offset: number) => format(addDays(base, offset), "yyyy-MM-dd");
const iso = (hoursAgo: number) =>
  subHours(new Date(base.getTime() + 9 * 3600 * 1000), hoursAgo).toISOString();

export const workspaces: Workspace[] = [
  { id: "ws-1", name: "TaskFlow Studio", plan: "Pro plan", initials: "TS" },
  { id: "ws-2", name: "Tanna Freelance", plan: "Free plan", initials: "TF" },
];

export const users: User[] = [
  {
    id: "u-1",
    name: "Jinkal Tanna",
    email: "jinkal@taskflowstudio.com",
    initials: "JT",
    role: "Owner",
    title: "Product & Frontend Lead",
    presence: "online",
    timezone: "Asia/Kolkata (GMT+5:30)",
    color: "bg-brand-soft text-brand",
  },
  {
    id: "u-2",
    name: "Rahul Patel",
    email: "rahul@taskflowstudio.com",
    initials: "RP",
    role: "Admin",
    title: "Backend Engineer",
    presence: "online",
    timezone: "Asia/Kolkata (GMT+5:30)",
    color: "bg-info-soft text-info",
  },
  {
    id: "u-3",
    name: "Neha Shah",
    email: "neha@taskflowstudio.com",
    initials: "NS",
    role: "Member",
    title: "UI/UX Designer",
    presence: "away",
    timezone: "Asia/Kolkata (GMT+5:30)",
    color: "bg-success-soft text-success",
  },
  {
    id: "u-4",
    name: "Aarav Mehta",
    email: "aarav@taskflowstudio.com",
    initials: "AM",
    role: "Member",
    title: "QA & Release Engineer",
    presence: "offline",
    timezone: "Asia/Dubai (GMT+4:00)",
    color: "bg-warning-soft text-warning",
  },
];

export const currentUserId = "u-1";

export const projects: Project[] = [
  {
    id: "p-1",
    key: "TFW",
    name: "TaskFlow Website",
    description:
      "Marketing site refresh with a new pricing page, product tour and documentation hub ahead of the public launch.",
    status: "active",
    health: "on_track",
    ownerId: "u-1",
    memberIds: ["u-1", "u-3", "u-2"],
    startDate: day(-38),
    dueDate: day(21),
    milestones: [
      { id: "m-1", title: "Design system sign-off", date: day(-14), done: true },
      { id: "m-2", title: "Content freeze", date: day(4), done: false },
      { id: "m-3", title: "Public launch", date: day(21), done: false },
    ],
  },
  {
    id: "p-2",
    key: "ERP",
    name: "College ERP",
    description:
      "Student, faculty and attendance modules for the institute portal, including role-based access and report exports.",
    status: "active",
    health: "at_risk",
    ownerId: "u-2",
    memberIds: ["u-2", "u-4", "u-1"],
    startDate: day(-64),
    dueDate: day(12),
    milestones: [
      { id: "m-4", title: "Attendance module beta", date: day(-6), done: true },
      { id: "m-5", title: "Exam results import", date: day(9), done: false },
      { id: "m-6", title: "Institute rollout", date: day(12), done: false },
    ],
  },
  {
    id: "p-3",
    key: "MOB",
    name: "Mobile App",
    description:
      "Cross-platform companion app covering offline task capture, push notifications and biometric sign-in.",
    status: "planning",
    health: "on_track",
    ownerId: "u-3",
    memberIds: ["u-3", "u-1", "u-4"],
    startDate: day(-9),
    dueDate: day(58),
    milestones: [
      { id: "m-7", title: "Prototype review", date: day(7), done: false },
      { id: "m-8", title: "Internal TestFlight build", date: day(30), done: false },
    ],
  },
  {
    id: "p-4",
    key: "MKT",
    name: "Marketing Portal",
    description:
      "Campaign planning workspace for the growth team with asset library, approval flow and performance reporting.",
    status: "on_hold",
    health: "off_track",
    ownerId: "u-1",
    memberIds: ["u-1", "u-2", "u-3", "u-4"],
    startDate: day(-52),
    dueDate: day(-3),
    milestones: [{ id: "m-9", title: "Asset library migration", date: day(-3), done: false }],
  },
];

type Seed = Omit<
  Task,
  | "id"
  | "key"
  | "comments"
  | "blockedBy"
  | "blocks"
  | "relatedTo"
  | "createdAt"
  | "updatedAt"
  | "attachmentIds"
  | "parentTaskId"
  | "recurrence"
  | "createdById"
> &
  Partial<Task>;

const seeds: Seed[] = [
  {
    title: "Build login page",
    description:
      "Implement the sign-in screen with email/password fields, validation states and a password visibility toggle.",
    projectId: "p-1",
    status: "in_progress",
    priority: "high",
    assigneeId: "u-1",
    startDate: day(-4),
    dueDate: day(1),
    estimateHours: 8,
    labels: ["frontend", "auth"],
    subtasks: [
      { id: "s-1", title: "Design layout", done: true },
      { id: "s-2", title: "Form validation", done: true },
      { id: "s-3", title: "API integration", done: false },
      { id: "s-4", title: "Responsive layout", done: false },
      { id: "s-5", title: "Testing", done: false },
    ],
  },
  {
    title: "Authentication API",
    description:
      "Token issuing, refresh rotation and password reset endpoints for the web and mobile clients.",
    projectId: "p-1",
    status: "in_review",
    priority: "urgent",
    assigneeId: "u-2",
    startDate: day(-7),
    dueDate: day(0),
    estimateHours: 12,
    labels: ["backend", "auth"],
    subtasks: [
      { id: "s-6", title: "Token issuing", done: true },
      { id: "s-7", title: "Refresh rotation", done: true },
      { id: "s-8", title: "Rate limiting", done: false },
    ],
  },
  {
    title: "Pricing page copy and layout",
    description: "Three-tier pricing table with annual toggle, FAQ block and comparison matrix.",
    projectId: "p-1",
    status: "todo",
    priority: "medium",
    assigneeId: "u-3",
    startDate: null,
    dueDate: day(5),
    estimateHours: 6,
    labels: ["content", "design"],
    subtasks: [
      { id: "s-9", title: "Draft tier benefits", done: false },
      { id: "s-10", title: "Build comparison table", done: false },
    ],
  },
  {
    title: "Frontend integration for auth",
    description:
      "Wire the login and register screens to the authentication service and handle session expiry.",
    projectId: "p-1",
    status: "todo",
    priority: "high",
    assigneeId: "u-1",
    startDate: null,
    dueDate: day(3),
    estimateHours: 10,
    labels: ["frontend", "auth"],
    subtasks: [{ id: "s-11", title: "Session refresh handling", done: false }],
  },
  {
    title: "End-to-end auth testing",
    description: "Cover happy path, wrong password, locked account and expired session flows.",
    projectId: "p-1",
    status: "backlog",
    priority: "medium",
    assigneeId: "u-4",
    startDate: null,
    dueDate: day(8),
    estimateHours: 6,
    labels: ["qa"],
    subtasks: [],
  },
  {
    title: "Documentation hub navigation",
    description: "Sidebar navigation, search and breadcrumb structure for the docs section.",
    projectId: "p-1",
    status: "completed",
    priority: "medium",
    assigneeId: "u-3",
    startDate: day(-16),
    dueDate: day(-4),
    estimateHours: 7,
    labels: ["frontend"],
    subtasks: [
      { id: "s-12", title: "Sidebar tree", done: true },
      { id: "s-13", title: "Search box", done: true },
    ],
  },
  {
    title: "Attendance report export",
    description: "Monthly attendance exports to CSV and PDF with faculty and department filters.",
    projectId: "p-2",
    status: "in_progress",
    priority: "high",
    assigneeId: "u-2",
    startDate: day(-5),
    dueDate: day(2),
    estimateHours: 9,
    labels: ["reports", "backend"],
    subtasks: [
      { id: "s-14", title: "CSV export", done: true },
      { id: "s-15", title: "PDF template", done: false },
    ],
  },
  {
    title: "Fix duplicate student records",
    description:
      "Import job creates duplicates when the enrolment number contains trailing spaces.",
    projectId: "p-2",
    status: "todo",
    priority: "urgent",
    assigneeId: "u-4",
    startDate: null,
    dueDate: day(-1),
    estimateHours: 4,
    labels: ["bug", "data"],
    subtasks: [],
  },
  {
    title: "Role-based access matrix",
    description:
      "Define permissions for admin, faculty, student and guest roles across every ERP module.",
    projectId: "p-2",
    status: "in_review",
    priority: "high",
    assigneeId: "u-1",
    startDate: day(-11),
    dueDate: day(1),
    estimateHours: 8,
    labels: ["security"],
    subtasks: [
      { id: "s-16", title: "Draft matrix", done: true },
      { id: "s-17", title: "Review with faculty", done: false },
    ],
  },
  {
    title: "Exam results import parser",
    description: "Parse spreadsheet uploads and validate grade ranges before writing results.",
    projectId: "p-2",
    status: "backlog",
    priority: "medium",
    assigneeId: null,
    startDate: null,
    dueDate: day(9),
    estimateHours: 12,
    labels: ["backend"],
    subtasks: [],
  },
  {
    title: "Weekly attendance summary email",
    description: "Recurring digest sent to faculty every Monday morning.",
    projectId: "p-2",
    status: "todo",
    priority: "low",
    assigneeId: "u-2",
    startDate: null,
    dueDate: day(6),
    estimateHours: 3,
    labels: ["notifications"],
    subtasks: [],
    recurrence: "weekly",
  },
  {
    title: "Offline task capture spec",
    description:
      "Define local cache behaviour, conflict handling and sync indicators for the mobile client.",
    projectId: "p-3",
    status: "in_progress",
    priority: "high",
    assigneeId: "u-3",
    startDate: day(-3),
    dueDate: day(4),
    estimateHours: 10,
    labels: ["spec", "mobile"],
    subtasks: [
      { id: "s-18", title: "Cache strategy", done: true },
      { id: "s-19", title: "Conflict rules", done: false },
      { id: "s-20", title: "Sync indicators", done: false },
    ],
  },
  {
    title: "Push notification design",
    description: "Notification categories, quiet hours and deep-link targets.",
    projectId: "p-3",
    status: "todo",
    priority: "medium",
    assigneeId: "u-3",
    startDate: null,
    dueDate: day(11),
    estimateHours: 5,
    labels: ["design", "mobile"],
    subtasks: [],
  },
  {
    title: "Biometric sign-in research",
    description: "Compare Face ID and fingerprint support across the target device matrix.",
    projectId: "p-3",
    status: "backlog",
    priority: "low",
    assigneeId: "u-4",
    startDate: null,
    dueDate: day(18),
    estimateHours: 4,
    labels: ["research"],
    subtasks: [],
  },
  {
    title: "Campaign asset library migration",
    description: "Move 400+ assets from the shared drive into the portal with tags and owners.",
    projectId: "p-4",
    status: "in_progress",
    priority: "urgent",
    assigneeId: "u-2",
    startDate: day(-20),
    dueDate: day(-3),
    estimateHours: 16,
    labels: ["migration"],
    subtasks: [
      { id: "s-21", title: "Export from drive", done: true },
      { id: "s-22", title: "Tag and assign owners", done: false },
    ],
  },
  {
    title: "Approval workflow states",
    description: "Draft, in review, approved and published states with reviewer assignment.",
    projectId: "p-4",
    status: "todo",
    priority: "high",
    assigneeId: "u-1",
    startDate: null,
    dueDate: day(2),
    estimateHours: 8,
    labels: ["workflow"],
    subtasks: [],
  },
  {
    title: "Campaign performance dashboard",
    description: "Spend, reach and conversion charts with channel breakdown.",
    projectId: "p-4",
    status: "backlog",
    priority: "medium",
    assigneeId: null,
    startDate: null,
    dueDate: day(16),
    estimateHours: 12,
    labels: ["reports"],
    subtasks: [],
  },
  {
    title: "Onboarding empty states",
    description: "Illustrated first-run states for projects, tasks and files.",
    projectId: "p-1",
    status: "completed",
    priority: "low",
    assigneeId: "u-3",
    startDate: day(-22),
    dueDate: day(-8),
    estimateHours: 5,
    labels: ["design"],
    subtasks: [],
  },
  {
    title: "Accessibility audit pass",
    description: "Keyboard traps, focus order and contrast checks across the main flows.",
    projectId: "p-1",
    status: "completed",
    priority: "high",
    assigneeId: "u-4",
    startDate: day(-13),
    dueDate: day(-2),
    estimateHours: 6,
    labels: ["a11y", "qa"],
    subtasks: [],
  },
  {
    title: "Faculty timetable conflicts",
    description: "Detect and warn about overlapping lecture slots when saving a timetable.",
    projectId: "p-2",
    status: "completed",
    priority: "medium",
    assigneeId: "u-2",
    startDate: day(-18),
    dueDate: day(-5),
    estimateHours: 9,
    labels: ["backend"],
    subtasks: [],
  },
  {
    title: "Daily standup checklist",
    description: "Recurring reminder for the team standup notes.",
    projectId: "p-3",
    status: "todo",
    priority: "low",
    assigneeId: "u-1",
    startDate: null,
    dueDate: day(0),
    estimateHours: 1,
    labels: ["process"],
    subtasks: [],
    recurrence: "daily",
  },
];

export const tasks: Task[] = seeds.map((seed, index) => {
  const project = projects.find((p) => p.id === seed.projectId)!;
  return {
    id: `t-${index + 1}`,
    key: `${project.key}-${100 + index}`,
    createdById: index % 3 === 0 ? "u-1" : index % 3 === 1 ? "u-2" : "u-3",
    comments: [],
    blockedBy: [],
    blocks: [],
    relatedTo: [],
    parentTaskId: null,
    recurrence: "none",
    attachmentIds: [],
    createdAt: iso(72 + index * 5),
    updatedAt: iso(index * 3 + 1),
    ...seed,
  } as Task;
});

const byTitle = (title: string) => tasks.find((t) => t.title === title)!;
byTitle("Frontend integration for auth").blockedBy = [byTitle("Authentication API").id];
byTitle("Authentication API").blocks = [byTitle("Frontend integration for auth").id];
byTitle("Frontend integration for auth").blocks = [byTitle("End-to-end auth testing").id];
byTitle("End-to-end auth testing").blockedBy = [byTitle("Frontend integration for auth").id];
byTitle("Build login page").relatedTo = [byTitle("Authentication API").id];
byTitle("Exam results import parser").blockedBy = [byTitle("Attendance report export").id];

byTitle("Build login page").comments = [
  {
    id: "c-1",
    authorId: "u-3",
    body: "Uploaded the final spacing tokens to Files — the form column should be 420px on desktop.",
    createdAt: iso(28),
  },
  {
    id: "c-2",
    authorId: "u-1",
    body: "@Rahul please review the API changes before I wire the form up tomorrow.",
    createdAt: iso(6),
  },
  {
    id: "c-3",
    authorId: "u-2",
    body: "Looking at it now. The refresh token response shape changed slightly, I'll post the payload here.",
    createdAt: iso(3),
  },
];

byTitle("Authentication API").comments = [
  {
    id: "c-4",
    authorId: "u-2",
    body: "Rate limiting is the last piece. Everything else is deployed to staging.",
    createdAt: iso(12),
  },
  {
    id: "c-5",
    authorId: "u-4",
    body: "@Rahul I found one edge case: expired refresh tokens return 500 instead of 401.",
    createdAt: iso(5),
  },
];

byTitle("Fix duplicate student records").comments = [
  {
    id: "c-6",
    authorId: "u-4",
    body: "Reproduced with the September import file. 14 duplicate rows created.",
    createdAt: iso(20),
  },
];

export const files: TaskFile[] = [
  {
    id: "f-1",
    name: "taskflow-design-system.fig",
    type: "Figma",
    size: 8_412_000,
    uploadedById: "u-3",
    uploadedAt: iso(30),
    projectId: "p-1",
  },
  {
    id: "f-2",
    name: "requirements.pdf",
    type: "PDF",
    size: 1_240_000,
    uploadedById: "u-3",
    uploadedAt: iso(54),
    projectId: "p-2",
  },
  {
    id: "f-3",
    name: "auth-api-contract.md",
    type: "Markdown",
    size: 24_500,
    uploadedById: "u-2",
    uploadedAt: iso(11),
    projectId: "p-1",
  },
  {
    id: "f-4",
    name: "attendance-sample.csv",
    type: "CSV",
    size: 380_000,
    uploadedById: "u-2",
    uploadedAt: iso(46),
    projectId: "p-2",
  },
  {
    id: "f-5",
    name: "mobile-flows.png",
    type: "Image",
    size: 2_100_000,
    uploadedById: "u-3",
    uploadedAt: iso(19),
    projectId: "p-3",
  },
  {
    id: "f-6",
    name: "campaign-brief-q4.docx",
    type: "Document",
    size: 640_000,
    uploadedById: "u-1",
    uploadedAt: iso(70),
    projectId: "p-4",
  },
  {
    id: "f-7",
    name: "release-checklist.xlsx",
    type: "Spreadsheet",
    size: 190_000,
    uploadedById: "u-4",
    uploadedAt: iso(8),
    projectId: "p-1",
  },
];

export const activities: Activity[] = [
  {
    id: "a-1",
    actorId: "u-1",
    action: "created task",
    target: "Build login page",
    projectId: "p-1",
    taskId: "t-1",
    createdAt: iso(2),
  },
  {
    id: "a-2",
    actorId: "u-2",
    action: "changed status to In Review on",
    target: "Authentication API",
    projectId: "p-1",
    taskId: "t-2",
    createdAt: iso(4),
  },
  {
    id: "a-3",
    actorId: "u-3",
    action: "uploaded",
    target: "requirements.pdf",
    projectId: "p-2",
    taskId: null,
    createdAt: iso(7),
  },
  {
    id: "a-4",
    actorId: "u-4",
    action: "commented on",
    target: "Fix duplicate student records",
    projectId: "p-2",
    taskId: "t-8",
    createdAt: iso(9),
  },
  {
    id: "a-5",
    actorId: "u-3",
    action: "completed milestone",
    target: "Design system sign-off",
    projectId: "p-1",
    taskId: null,
    createdAt: iso(26),
  },
  {
    id: "a-6",
    actorId: "u-2",
    action: "joined project",
    target: "Mobile App",
    projectId: "p-3",
    taskId: null,
    createdAt: iso(33),
  },
  {
    id: "a-7",
    actorId: "u-1",
    action: "assigned Aarav Mehta to",
    target: "End-to-end auth testing",
    projectId: "p-1",
    taskId: "t-5",
    createdAt: iso(40),
  },
];

export const notifications: AppNotification[] = [
  {
    id: "n-1",
    type: "assignment",
    actorId: "u-2",
    title: "Rahul assigned you a task",
    body: "Frontend integration for auth — due in 3 days",
    createdAt: iso(1),
    read: false,
    taskId: "t-4",
  },
  {
    id: "n-2",
    type: "due",
    actorId: null,
    title: "Authentication API is due tomorrow",
    body: "TaskFlow Website · Urgent priority",
    createdAt: iso(3),
    read: false,
    taskId: "t-2",
  },
  {
    id: "n-3",
    type: "mention",
    actorId: "u-3",
    title: "Neha mentioned you in a comment",
    body: '"@Jinkal the spacing tokens are updated in Files."',
    createdAt: iso(6),
    read: false,
    taskId: "t-1",
  },
  {
    id: "n-4",
    type: "milestone",
    actorId: null,
    title: "TaskFlow Website milestone completed",
    body: "Design system sign-off was marked complete",
    createdAt: iso(26),
    read: true,
    projectId: "p-1",
  },
  {
    id: "n-5",
    type: "comment",
    actorId: "u-4",
    title: "Aarav commented on Fix duplicate student records",
    body: "Reproduced with the September import file.",
    createdAt: iso(20),
    read: true,
    taskId: "t-8",
  },
];

export const savedViews: SavedView[] = [
  { id: "v-1", name: "My Tasks", filters: { assigneeId: currentUserId } },
  { id: "v-2", name: "High Priority", filters: { priority: ["urgent", "high"] } },
  { id: "v-3", name: "Overdue", filters: { overdue: true } },
  { id: "v-4", name: "Blocked", filters: { blocked: true } },
  { id: "v-5", name: "Unassigned", filters: { assigneeId: "unassigned" } },
];

export const taskTemplates: TaskTemplate[] = [
  {
    id: "tpl-1",
    name: "Website Launch",
    description: "Everything needed to take a marketing site from content freeze to production.",
    tasks: [
      { title: "Prepare content", priority: "high", estimateHours: 6 },
      { title: "UI testing", priority: "medium", estimateHours: 4 },
      { title: "Browser testing", priority: "medium", estimateHours: 4 },
      { title: "Performance testing", priority: "high", estimateHours: 5 },
      { title: "Deploy", priority: "urgent", estimateHours: 2 },
      { title: "Production verification", priority: "high", estimateHours: 2 },
    ],
  },
  {
    id: "tpl-2",
    name: "New Feature Kickoff",
    description: "Standard discovery-to-delivery checklist for a mid-sized feature.",
    tasks: [
      { title: "Write feature spec", priority: "high", estimateHours: 5 },
      { title: "Design review", priority: "medium", estimateHours: 3 },
      { title: "Implementation", priority: "high", estimateHours: 16 },
      { title: "Write tests", priority: "medium", estimateHours: 6 },
      { title: "Documentation", priority: "low", estimateHours: 3 },
    ],
  },
  {
    id: "tpl-3",
    name: "Sprint Retrospective",
    description: "Close out a sprint with notes, follow-ups and planning.",
    tasks: [
      { title: "Collect team feedback", priority: "medium", estimateHours: 2 },
      { title: "Summarise metrics", priority: "medium", estimateHours: 2 },
      { title: "Create follow-up tasks", priority: "high", estimateHours: 2 },
    ],
  },
];

export const completionTrend = Array.from({ length: 12 }, (_, i) => ({
  date: format(subDays(base, 11 - i), "MMM d"),
  completed: [2, 4, 3, 6, 5, 7, 4, 8, 6, 9, 7, 10][i],
  created: [5, 3, 6, 4, 7, 5, 6, 6, 8, 5, 9, 6][i],
}));

export const allLabels = Array.from(new Set(tasks.flatMap((t) => t.labels))).sort();
