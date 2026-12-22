import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Grão a Grão: Bíblia',
    short_name: 'Grão a Grão',
    description: 'Leia, busque e marque a Bíblia inteira, com ou sem internet.',
    lang: 'pt-BR',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FBFCFB',
    theme_color: '#FBFCFB',
    categories: ['books', 'education', 'lifestyle'],
    icons: [
      { src: '/icones/livro-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icones/livro-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icones/livro-mascara-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Buscar na Bíblia', url: '/biblia' },
      { name: 'Guardados', url: '/guardados' },
    ],
  }
}
