import type { NextConfig } from 'next'

const config: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // Sem isto, o next dev escreve um AGENTS.md por conta própria.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
}

export default config
