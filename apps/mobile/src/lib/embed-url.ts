/**
 * Where the scene WebView may go. Pure functions (no React Native imports) so they are unit-tested.
 *
 * Only the exact origin of EXPO_PUBLIC_WEB_URL is allowed: same scheme, host and port. A look-alike such as
 * https://doit-pink.vercel.app.evil.com, a URL with credentials (user@host), or any other scheme is refused.
 */
export interface EmbedTarget {
  origin: string;
  embedUrl: string;
}

const AUTHORITY = /^(https?):\/\/([^/?#]*)(.*)$/i;
const HOST_PORT = /^([a-z0-9.-]+|\[[0-9a-f:.]+\])(?::(\d{1,5}))?$/i;
const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);

function originOf(url: string): string | null {
  const m = AUTHORITY.exec(url.trim());
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  const authority = m[2];
  if (!authority || authority.includes("@")) return null;
  const hp = HOST_PORT.exec(authority);
  if (!hp) return null;
  const host = hp[1].toLowerCase();
  const port = hp[2];
  const defaultPort = scheme === "https" ? "443" : "80";
  return `${scheme}://${host}${port && port !== defaultPort ? `:${port}` : ""}`;
}

/**
 * Parses EXPO_PUBLIC_WEB_URL. HTTPS is required, except plain http for localhost or a LAN IP
 * (for testing against `pnpm dev` on your computer). Returns null when missing or unusable.
 */
export function embedTarget(webUrl: string | undefined | null): EmbedTarget | null {
  if (!webUrl) return null;
  const origin = originOf(webUrl);
  if (!origin) return null;
  const host = origin.replace(/^https?:\/\//, "").replace(/:\d+$/, "");
  if (origin.startsWith("http://") && !isLocal(host)) return null;
  return { origin, embedUrl: `${origin}/embed` };
}

/** True only for URLs on exactly this origin (plus about:blank, which WebViews load internally). */
export function isAllowedUrl(url: string, origin: string): boolean {
  if (url === "about:blank") return true;
  return originOf(url) === origin;
}
