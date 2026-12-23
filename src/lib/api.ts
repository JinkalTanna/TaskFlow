const apiUrl = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8787";
const tokenKey = "taskflow-api-token";

export const isLocalApiEnabled = Boolean(apiUrl);
export const hasApiSession = () =>
  typeof window !== "undefined" && Boolean(window.localStorage.getItem(tokenKey));

type AuthResponse = {
  token: string;
  user: { id: string; email: string; name: string };
  workspaceId: string | null;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = typeof window === "undefined" ? null : window.localStorage.getItem(tokenKey);
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new Error(
      "Cannot reach the TaskFlow server. Stop existing dev servers, then run npm run dev from the project folder.",
    );
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "The server could not complete that request.");
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

export async function registerWithApi(input: { name: string; email: string; password: string }) {
  const response = await request<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  window.localStorage.setItem(tokenKey, response.token);
  return response;
}

export async function loginWithApi(input: { email: string; password: string }) {
  const response = await request<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  window.localStorage.setItem(tokenKey, response.token);
  return response;
}

export { request as apiRequest };
