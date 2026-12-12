/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@do-it/scene-core", "@do-it/themes"],
};
export default nextConfig;
