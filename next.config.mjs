/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns", "recharts"],
  },
  // Separate build dir per dev instance so a second `next dev` on a different
  // port doesn't collide on the shared .next/dev lock.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    const configuredApiBaseUrl = process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080'
    const API_BASE_URL = configuredApiBaseUrl.replace(/\/graphql\/?$/, '').replace(/\/+$/, '')
    const LAB_API_BASE_URL = (process.env.LAB_API_BASE_URL || 'http://localhost:8086').replace(/\/+$/, '')
    const SUPABASE_INTERNAL_URL = process.env.SUPABASE_INTERNAL_URL || 'http://host.docker.internal:55321'

    return [
      // Your existing backend proxy
      {
        source: '/graphql',
        destination: `${API_BASE_URL}/graphql`,
      },
      // Standalone MedLab service proxy (must come before generic /api/:path*)
      {
        source: '/api/lab/:path*',
        destination: `${LAB_API_BASE_URL}/api/lab/:path*`,
      },
      {
        source: '/api/:path*',
        destination: `${API_BASE_URL}/api/:path*`,
      },
      // Supabase storage proxy for SIGNED files (NEW - different path)
      {
        source: '/storage/sign/:path*',
        destination: `${SUPABASE_INTERNAL_URL}/storage/v1/object/sign/:path*`,
      },
      // Supabase storage proxy for PUBLIC files (existing)
      {
        source: '/supa/:path*',
        destination: `${SUPABASE_INTERNAL_URL}/storage/v1/object/public/:path*`,
      },
    ]
  },
}

export default nextConfig