import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { Avisos } from '@/componentes/Avisos'
import { Guardiao } from '@/componentes/Guardiao'
import { PARTIDA } from '@/nucleo/ajustes'
import { RECARGA } from '@/nucleo/recarga'
import '@/estilos/base.css'

const ui = localFont({
  src: '../../node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2',
  weight: '400 900',
  variable: '--fonte-ui',
  display: 'swap',
})
const ler = localFont({
  src: [
    { path: '../../node_modules/@fontsource-variable/andada-pro/files/andada-pro-latin-wght-normal.woff2', style: 'normal', weight: '400 840' },
    { path: '../../node_modules/@fontsource-variable/andada-pro/files/andada-pro-latin-wght-italic.woff2', style: 'italic', weight: '400 840' },
  ],
  variable: '--fonte-ler',
  display: 'swap',
})

const RESUMO = 'Leia a Bíblia inteira em português, faça lições curtas e jogue, com ou sem internet. Grátis e sem cadastro.'

export const metadata: Metadata = {
  // Quem recebe o link por mensagem vê a imagem só se o endereço dela for completo.
  metadataBase: new URL(process.env.ENDERECO_DO_APP ?? 'https://grao-a-grao-three.vercel.app'),
  title: { default: 'Grão a Grão', template: '%s | Grão a Grão' },
  description: RESUMO,
  applicationName: 'Grão a Grão',
  appleWebApp: { capable: true, title: 'Grão a Grão', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/icones/livro-32.png', sizes: '32x32' },
      { url: '/icones/livro-192.png', sizes: '192x192' },
    ],
    apple: '/icones/livro-180.png',
  },
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: 'Grão a Grão',
    title: 'Grão a Grão: a Bíblia, um pouco por dia',
    description: RESUMO,
    images: [{ url: '/icones/link.png', width: 1200, height: 630, alt: 'Grão a Grão. A Bíblia, um pouco por dia.' }],
  },
  twitter: { card: 'summary_large_image' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FBFCFB',
}

export default function Raiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${ui.variable} ${ler.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${PARTIDA};${RECARGA}` }} />
      </head>
      <body>
        {children}
        <Avisos />
        <Guardiao />
      </body>
    </html>
  )
}
