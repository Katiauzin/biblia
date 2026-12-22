import type { NextConfig } from 'next'

// A Vercel põe aqui a identificação da publicação. Com ela, o Next espera a mesma identificação em cada
// resposta, e arquivo estático não manda: toda troca de tela virava recarregar a página, sem o ?l=JHN&c=3.
delete process.env.NEXT_DEPLOYMENT_ID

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
