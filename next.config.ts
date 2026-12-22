import type { NextConfig } from 'next'

// A Vercel põe aqui a identificação da publicação. Com ela, o Next espera a mesma identificação em cada
// resposta, e arquivo estático não manda: toda troca de tela virava recarregar a página, sem o ?l=JHN&c=3.
delete process.env.NEXT_DEPLOYMENT_ID

/** No computador de quem programa, a sala online vem de `npm run servir 4400`. Publicada, ela é api/sala.ts. */
const EM_CASA = process.env.NODE_ENV === 'development'

const config: NextConfig = {
  ...(EM_CASA ? { rewrites: async () => [{ source: '/api/:x*', destination: 'http://localhost:4400/api/:x*' }] } : { output: 'export' as const }),
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // Sem isto, o next dev escreve um AGENTS.md por conta própria.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
}

export default config
