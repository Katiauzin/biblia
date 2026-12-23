import { readFileSync } from 'node:fs'
import bloqueios from '../conteudo/bloqueios.json'
import correcoes from '../conteudo/correcoes-blivre.json'
import dias from '../conteudo/versiculos-do-dia.json'
import blivre from '../src/conteudo/blivre.json'
import { TIPOS, type Passagem } from '../src/nucleo/fio'
import { lerCodigo } from '../src/nucleo/referencia'
import { textoDasPartes, textoDe } from '../src/nucleo/texto'
import type { Livro } from '../src/nucleo/tipos'
import { lerTrecho } from '../src/nucleo/trecho'
import { temNome } from './conferir-jogos'

/**
 * Confere as passagens do Fio do dia: `npx tsx scripts/conferir-fio.ts <arquivo.json> [parte]`.
 * Com `parte`, o arquivo pode ter só alguns dos 90 dias. Mostra cada passagem com o texto da Bíblia Livre.
 */
const abertos = new Map<string, Livro>()
const livro = (l: string) => {
  if (!abertos.has(l)) abertos.set(l, JSON.parse(readFileSync(`public/biblia/blivre/${blivre.versao}/${l}.json`, 'utf8')))
  return abertos.get(l)!
}
const capitulo = (l: string, c: number) => livro(l).capitulos[c - 1]

/** Já estão certos: a nota foi para o lugar dela, ou a palavra foi corrigida. Não viram pergunta, mas podem ser lidos no meio da passagem. */
const LEGIVEIS = new Set(correcoes.filter((c) => c.tipo === 'nota' || c.tipo === 'sentido').map((c) => c.ref))

export function falhasDaPassagem(p: Passagem): { erros: string[]; texto: string } {
  const [ref, t] = [lerCodigo(p.ref), lerTrecho(p.trecho)]
  if (!ref || !t) return { erros: ['código que não existe'], texto: '' }
  const versos = capitulo(t.l, t.c).versos
  const dentro = versos.filter((x) => t.vs.some((v) => v >= x.v && v <= (x.ate ?? x.v)))
  const textos = dentro.map(textoDe)
  const antes = versos[versos.indexOf(dentro[0]) - 1]
  const n = t.vs.at(-1)! - t.vs[0] + 1
  const regras: [string, boolean][] = [
    ['fora do capítulo do versículo', ref.l !== t.l || ref.c !== t.c],
    ['não contém o versículo do dia', !t.vs.includes(ref.v)],
    ['os versículos não são seguidos', n !== t.vs.length],
    ['tem menos de 3 ou mais de 12 versículos', n < 3 || n > 12],
    ['tipo desconhecido', !TIPOS.includes(p.tipo)],
    ['toca em trecho bloqueado', bloqueios.some((b) => { if (LEGIVEIS.has(b.ref) && b.ref !== p.ref) return false; const de = lerCodigo(b.ref)!; return de.l === t.l && de.c === t.c && t.vs.some((v) => v >= de.v && v <= (b.ate ?? de.v)) })],
    ['começa no meio de uma frase', !/^[“‘(]*\p{Lu}/u.test(textos[0] ?? '')],
    ['o versículo anterior não terminou a frase', !!antes && !/[.!?:][”’)]*$/.test(textoDe(antes))],
    ['o último versículo não termina a frase', !/[.!?][”’)]*( \(Selá\))?$/.test(textos.at(-1) ?? '')],
  ]
  return { erros: regras.filter(([, ruim]) => ruim).map(([nome]) => nome), texto: dentro.map((x, i) => `  ${x.v}${x.aviso ? ' [aviso]' : ''} ${textos[i]}`).join('\n') }
}

export const MAX_QUEM = 60
/** Palavras que abrem a linha, e "Deus", que alguns salmos só chamam de SENHOR. Qualquer outra com maiúscula é nome, e tem que estar no texto. */
const COMUNS = new Set('Bíblia Cântico Carta Conselhos Depois Deus Em Lamento No Oração Pelo Salmo Um Uma'.split(' '))

/** A linha que diz quem fala. Nos Salmos, o nome tem que estar no próprio salmo ou no título dele: nem todos são de Davi. */
export function falhasDeQuem({ trecho, quem }: Pick<Passagem, 'trecho' | 'quem'>): string[] {
  if (!quem?.trim()) return ['não diz quem fala']
  const { l, c } = lerTrecho(trecho)!
  const texto = (l === 'PSA' ? [capitulo(l, c)] : livro(l).capitulos).flatMap((x) => [textoDasPartes(x.titulo ?? []), ...x.versos.map(textoDe)]).join(' ')
  const nomes = (quem.match(/\p{Lu}\p{L}+/gu) ?? []).filter((n) => !COMUNS.has(n))
  const regras: [string, boolean][] = [
    [`tem mais de ${MAX_QUEM} letras`, quem.length > MAX_QUEM],
    ['termina com ponto', /[.!?:;,]$/.test(quem)],
    ['tem travessão ou ponto no meio', /[—–·]/.test(quem)],
    ['tem palavra toda em maiúsculas', /\p{Lu}{2}/u.test(quem)],
    ...nomes.map((n): [string, boolean] => [`o texto não traz o nome ${n}`, !temNome(texto, n)]),
  ]
  return regras.filter(([, ruim]) => ruim).map(([nome]) => nome)
}

if (process.argv[1]?.endsWith('conferir-fio.ts')) {
  const lista: Passagem[] = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  let erros = 0
  for (const p of lista) {
    const r = falhasDaPassagem(p)
    const todos = [...r.erros, ...falhasDeQuem(p)]
    erros += todos.length
    console.log(`${p.ref} em ${p.trecho} (${p.tipo}) ${p.quem}${todos.length ? ' ERRO: ' + todos.join('; ') : ''}\n${r.texto}\n`)
  }
  const refs = lista.map((p) => p.ref)
  if (!process.argv[3] && refs.join() !== dias.join()) console.log(++erros && 'ERRO: não são os 90 versículos do dia, na mesma ordem')
  console.log(`${lista.length} passagens, ${erros} erros`)
  process.exitCode = erros ? 1 : 0
}
