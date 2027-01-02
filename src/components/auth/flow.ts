/** Small browser-only helpers shared by the sign-in, sign-up, OTP and invite pages. */

const REDIRECT_KEY = "tfp-redirect";
const OTP_KEY = "tfp-otp-sent";
const REDIRECT_TTL_MS = 60 * 60 * 1000;

/** Returns `value` only when it is a same-origin path that is safe to navigate to. */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.includes("\\")) return undefined;
  const base = "https://taskflow.invalid";
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return undefined;
  }
  if (url.origin !== base || url.pathname.startsWith("//")) return undefined;
  if (["/", "/login", "/register"].includes(url.pathname.toLowerCase())) return undefined;
  return url.pathname + url.search + url.hash;
}

/** For `validateSearch` and `<Link search>`. */
export function redirectSearch(value: unknown): { redirect?: string } {
  const redirect = safeRedirect(value);
  return redirect ? { redirect } : {};
}

/** Survives leaving the site for Google sign-in or an email link. */
export function rememberRedirect(value: string | undefined) {
  const path = safeRedirect(value);
  if (path) {
    window.localStorage.setItem(REDIRECT_KEY, JSON.stringify({ path, at: Date.now() }));
  } else {
    window.localStorage.removeItem(REDIRECT_KEY);
  }
}

export function takeRedirect(): string | undefined {
  const raw = window.localStorage.getItem(REDIRECT_KEY);
  window.localStorage.removeItem(REDIRECT_KEY);
  if (!raw) return undefined;
  try {
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: number };
    return Date.now() - (at ?? 0) < REDIRECT_TTL_MS ? safeRedirect(path) : undefined;
  } catch {
    return undefined;
  }
}

export const markOtpSent = (email: string) =>
  window.sessionStorage.setItem(OTP_KEY, email.trim().toLowerCase());

export const wasOtpSent = (email: string) =>
  window.sessionStorage.getItem(OTP_KEY) === email.trim().toLowerCase();
