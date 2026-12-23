/** Depois do `next build`: gera out/sw.js com a lista de arquivos do app. */
import { readFileSync, statSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { injectManifest } from '@serwist/build'
import { build } from 'esbuild'
import { RAIZ } from './importar-biblia'

const out = join(RAIZ, 'out')
const temporario = join(out, 'sw-base.js')

// Com a identificação da publicação na página, toda troca de tela vira recarregar (veja next.config.ts).
if (readFileSync(join(out, 'ler.html'), 'utf8').includes('data-dpl-id')) throw new Error('As telas saíram com data-dpl-id: os links para versículos perderiam o endereço.')

await build({
  entryPoints: [join(RAIZ, 'src/sw/sw.ts')],
  outfile: temporario,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
})

const { count, size, warnings } = await injectManifest({
  swSrc: temporario,
  swDest: join(out, 'sw.js'),
  globDirectory: out,
  globPatterns: ['**/*.{html,js,css,txt,woff2,png,svg,webmanifest,json,m4a}'],
  // Os livros têm cache próprio, com andamento na tela.
  globIgnores: ['biblia/*/*/**', 'sw.js', 'sw-base.js', '**/*.map', 'icones/*512.png', 'icones/link.png', 'robots.txt', '404.html', '_not-found*', '_not-found/**'],
  // Endereços como a pessoa os abre: /ler, não /ler.html, que na Vercel é redirecionado.
  manifestTransforms: [
    (lista) => ({ manifest: lista.map((e) => ({ ...e, url: '/' + e.url.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '') })) }),
  ],
  dontCacheBustURLsMatching: /_next\/static\//,
  maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
})
rmSync(temporario)
if (warnings.length) throw new Error(warnings.join('\n'))
console.log(`sw.js (${Math.round(statSync(join(out, 'sw.js')).size / 1024)} KB): ${count} arquivos, ${Math.round(size / 1024)} KB para guardar`)
