import { requireSupabase } from "@/lib/supabase";

const sessionKey = "taskflow-supabase-session";
type Row = Record<string, unknown>;

const toSnake = (value: string) => value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const serialise = (input: Row) =>
  Object.fromEntries(
    Object.entries(input)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [toSnake(key), value]),
  );
const readableError = (message: string) =>
  /Invalid login credentials/i.test(message)
    ? "Email or password is incorrect."
    : /already registered/i.test(message)
      ? "An account with this email already exists. Sign in instead."
      : /token has expired|otp.*expired/i.test(message)
        ? "That code has expired. Request a new 6-digit code and try again."
        : /token is invalid|invalid.*otp|invalid token/i.test(message)
          ? "Invalid 6-digit code. Please double-check your inbox and try again."
          : /rate limit|too many requests|for security purposes/i.test(message)
            ? "Too many requests. Please wait a minute before trying again."
            : /signups not allowed/i.test(message)
              ? "No account found for this email. Create an account first."
              : message;

export const isLocalApiEnabled = true;
export const hasApiSession = () =>
  typeof window !== "undefined" &&
  Boolean(
    window.localStorage.getItem(sessionKey) ||
    Object.keys(window.localStorage).some(
      (key) => key.startsWith("sb-") && key.endsWith("-auth-token"),
    ),
  );

export async function registerWithApi(input: { name: string; email: string; password: string }) {
  const { data, error } = await requireSupabase().auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: { name: input.name }, emailRedirectTo: `${window.location.origin}/login` },
  });
  if (error) throw new Error(readableError(error.message));
  if (!data.user) throw new Error("Account creation did not return a user. Please try again.");
  // Supabase returns an empty identities array instead of an error for repeated signups.
  if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("An account with this email already exists. Sign in instead.");
  }
  if (data.session) window.localStorage.setItem(sessionKey, "active");
  return {
    user: { id: data.user.id, email: data.user.email ?? input.email, name: input.name },
    needsEmailConfirmation: !data.session,
  };
}

export async function loginWithApi(input: { email: string; password: string }) {
  const { data, error } = await requireSupabase().auth.signInWithPassword(input);
  if (error) throw new Error(readableError(error.message));
  if (!data.user) throw new Error("Sign in did not return a user. Please try again.");
  window.localStorage.setItem(sessionKey, "active");
  return {
    user: {
      id: data.user.id,
      email: data.user.email ?? input.email,
      name: String(data.user.user_metadata["name"] ?? data.user.email?.split("@")[0] ?? "User"),
    },
    needsEmailConfirmation: false,
  };
}

export async function resendConfirmationEmail(email: string) {
  const { error } = await requireSupabase().auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${window.location.origin}/login` },
  });
  if (error) throw new Error(readableError(error.message));
}

export async function requestPasswordReset(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw new Error(readableError(error.message));
}

export async function updatePassword(password: string) {
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (error) throw new Error(readableError(error.message));
}

export async function verifySignupOtp(email: string, token: string) {
  const { data, error } = await requireSupabase().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "signup",
  });
  if (error) throw new Error(readableError(error.message));
  if (data.session) window.localStorage.setItem(sessionKey, "active");
  return data;
}

export async function sendLoginOtp(email: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${window.location.origin}/login`,
    },
  });
  if (error) throw new Error(readableError(error.message));
}

export async function verifyLoginOtp(email: string, token: string) {
  const { data, error } = await requireSupabase().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email",
  });
  if (error) throw new Error(readableError(error.message));
  if (data.session) window.localStorage.setItem(sessionKey, "active");
  return data;
}

export async function sendRecoveryOtp(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw new Error(readableError(error.message));
}

export async function verifyRecoveryOtp(email: string, token: string) {
  const { data, error } = await requireSupabase().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "recovery",
  });
  if (error) throw new Error(readableError(error.message));
  if (data.session) window.localStorage.setItem(sessionKey, "active");
  return data;
}

export async function signInWithGoogle() {
  const { error } = await requireSupabase().auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        prompt: "select_account",
      },
    },
  });
  if (error) throw new Error(readableError(error.message));
}

export function markApiSessionActive() {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(sessionKey, "active");
  }
}

export async function getAccessToken(): Promise<string | null> {
  const { supabase } = await import("@/lib/supabase");
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function signOutWithApi() {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(sessionKey);
  }
  const { supabase } = await import("@/lib/supabase");
  if (supabase) {
    await supabase.auth.signOut();
  }
}

async function workspaceContext() {
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) throw new Error("Your session has expired. Please sign in again.");
  const { data: membership, error } = await client
    .from("workspace_members")
    .select("workspace_id, workspaces(id, name, plan)")
    .eq("user_id", auth.user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!membership) throw new Error("Your workspace is still being created. Refresh in a moment.");
  return {
    client,
    user: auth.user,
    workspaceId: membership.workspace_id,
    workspace: membership.workspaces,
  };
}

export async function acceptWorkspaceInvitation(token: string) {
  const trimmed = token.trim();
  if (!trimmed) throw new Error("Invitation token is missing.");
  const { data, error } = await requireSupabase().rpc("accept_workspace_invitation", {
    p_token: trimmed,
  });
  if (error) throw new Error(readableError(error.message));
  return data as { workspace_id: string; role: string };
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const body = init.body ? (JSON.parse(String(init.body)) as Row) : {};
  const { client, user, workspaceId, workspace } = await workspaceContext();
  if (path === "/api/bootstrap") {
    const results = await Promise.all([
      client.from("profiles").select("id, name").eq("id", user.id).single(),
      client
        .from("projects")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("tasks")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("commitments")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("assumptions")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      client
        .from("decisions")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("decided_at", { ascending: false }),
    ]);
    const issue = results.find((result) => result.error)?.error;
    if (issue) throw new Error(issue.message);
    const [
      profileResult,
      projectsResult,
      tasksResult,
      commitmentsResult,
      assumptionsResult,
      decisionsResult,
    ] = results;
    const memberWorkspace = Array.isArray(workspace) ? workspace[0] : workspace;
    return {
      workspaceId,
      workspace: {
        id: workspaceId,
        name: memberWorkspace?.name ?? "My workspace",
        plan: memberWorkspace?.plan ?? "free",
      },
      user: {
        id: user.id,
        email: user.email ?? "",
        name: profileResult.data?.name ?? user.email?.split("@")[0] ?? "User",
      },
      projects: projectsResult.data ?? [],
      tasks: tasksResult.data ?? [],
      commitments: commitmentsResult.data ?? [],
      assumptions: assumptionsResult.data ?? [],
      decisions: decisionsResult.data ?? [],
    } as T;
  }
  const match = path.match(
    /^\/api\/(projects|tasks|commitments|assumptions|decisions)(?:\/([^/]+))?$/,
  );
  if (!match || !match[1]) throw new Error("This action is not available in the hosted app yet.");
  const table = match[1];
  const id = match[2];
  const record = serialise(body);
  delete record["workspace_id"];
  const defaults: Row = { workspace_id: workspaceId };
  if (table === "tasks") defaults["created_by"] = user.id;
  if (table === "projects") defaults["owner_id"] = user.id;
  const result =
    method === "POST"
      ? await client
          .from(table)
          .insert({ ...defaults, ...record })
          .select()
          .single()
      : method === "PATCH" && id
        ? await client.from(table).update(record).eq("id", id).select().single()
        : method === "DELETE" && id
          ? await client.from(table).delete().eq("id", id).select().maybeSingle()
          : null;
  if (!result) throw new Error("Unsupported data operation.");
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}
