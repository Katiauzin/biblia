/**
 * Gera public/busca.js, o trabalhador da busca, antes do `next dev` e do `next build`.
 * O Next também sabe montar trabalhadores, mas passa as configurações pelo endereço (#params=...), e elas
 * se perdem quando o service worker entrega o arquivo guardado: a busca parava em quem já tinha o app.
 */
import { join } from 'node:path'
import { build } from 'esbuild'
import { RAIZ } from './importar-biblia'

await build({
  entryPoints: [join(RAIZ, 'src/dados/busca.worker.ts')],
  outfile: join(RAIZ, 'public/busca.js'),
  tsconfig: join(RAIZ, 'tsconfig.json'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
})
