/** @type {import('next').NextConfig} */

// /embed and /embed/wallpaper are shown inside the mobile app's WebView. Lock it down: only this site's own scripts,
// styles, fonts and images; no network calls to other hosts (so no Supabase); no referrer.
// Next.js needs inline scripts for hydration, and dev mode needs eval for fast refresh.
const embedCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${process.env.NODE_ENV === "development" ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@do-it/scene-core", "@do-it/themes", "@do-it/data"],
  async headers() {
    return [
      {
        // /embed and /embed/wallpaper
        source: "/embed/:path*",
        headers: [
          { key: "Content-Security-Policy", value: embedCsp },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};
export default nextConfig;
