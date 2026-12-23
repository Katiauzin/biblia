/** O que o conteúdo põe entre aspas tem que estar na Bíblia do app, palavra por palavra. Uso: npx tsx scripts/conferir-citacoes.ts */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { palavrasDe } from '../src/nucleo/jogos'
import { normalizar, textoDasPartes, textoDe } from '../src/nucleo/texto'
import { lerTrecho } from '../src/nucleo/trecho'
import { capitulo, type Achado } from './conferir-perguntas'

/** Menos que isto é apelido, nome ou palavra em destaque, e não citação. */
const MINIMO = 4
const solto = (s: string) => ` ${normalizar(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
/** Os campos que já têm conferência própria, letra por letra. */
const FORA = new Set(['evidencia', 'id', 'fato', 'ref', 'referencia', 'refs', 'levar'])

/** As citações que não estão em nenhum capítulo das referências do próprio item. Onde há um corte (...) ou uma lacuna (___), confere cada lado. */
export function citacoesSoltas(item: object): string[] {
  const textos: string[] = []
  const refs: string[] = []
  const andar = (x: unknown, chave = ''): void => {
    if (typeof x === 'string') (['ref', 'referencia', 'refs', 'levar'].includes(chave) ? refs : FORA.has(chave) ? [] : textos).push(x)
    else if (Array.isArray(x)) x.forEach((y) => andar(y, chave))
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) andar(y, k)
  }
  andar(item)
  const caps = [...new Set(refs.flatMap((r) => lerTrecho(r) ?? []).map(({ l, c }) => `${l}.${c}`))].map((k) => {
    const [l, c] = k.split('.')
    const cap = capitulo(l, Number(c))
    return solto([textoDasPartes(cap.titulo ?? []), ...cap.versos.map(textoDe)].join(' '))
  })
  return textos.flatMap((t) => [...t.matchAll(/“([^”]+)”/g)].map((m) => m[1])).filter((c) => palavrasDe(c).length >= MINIMO && !c.split(/\s*(?:\[?\.\.\.\]?|…|_{2,})\s*/).every((p) => !p || caps.some((x) => x.includes(solto(p)))))
}

type Item = { id?: string; palavra?: string; licoes?: Item[] }
export const conferirCitacoes = (arquivos: readonly string[]): Achado[] =>
  arquivos.flatMap((a) =>
    (JSON.parse(readFileSync(a, 'utf8')) as Item[])
      .flatMap((x) => x.licoes ?? [x])
      .flatMap((x) => citacoesSoltas(x).map((c) => ({ id: `${a.split('/').at(-1)} ${x.id ?? x.palavra}`, motivo: `“${c}” não está no texto` }))),
  )
export const COM_CITACOES = ['conteudo/perguntas.json', 'conteudo/trilha.json', ...['personagens', 'linhas', 'pares', 'afirmacoes', 'falas', 'pistas', 'quadros'].map((x) => `conteudo/jogos/${x}.json`)]

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const erros = conferirCitacoes(process.argv[2] ? process.argv.slice(2) : COM_CITACOES)
  for (const e of erros) console.log(`ERRO  ${e.id}: ${e.motivo}`)
  console.log(`${erros.length} citações fora do texto`)
  process.exitCode = erros.length ? 1 : 0
}
