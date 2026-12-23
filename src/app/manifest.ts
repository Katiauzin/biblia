import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Grão a Grão: Bíblia',
    short_name: 'Grão a Grão',
    description: 'Leia a Bíblia inteira, faça lições curtas e jogue, com ou sem internet.',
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
      { name: 'Trilha', url: '/trilha' },
      { name: 'Jogar', url: '/jogar' },
      { name: 'Buscar na Bíblia', url: '/biblia' },
      { name: 'Guardados', url: '/guardados' },
    ],
  }
}
