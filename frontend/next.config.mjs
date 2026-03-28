/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  transpilePackages: ['@tanstack/react-query'],
  async rewrites() {
    return []
  },
}

export default nextConfig
