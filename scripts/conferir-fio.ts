import { readFileSync } from 'node:fs'
import bloqueios from '../conteudo/bloqueios.json'
import dias from '../conteudo/versiculos-do-dia.json'
import blivre from '../src/conteudo/blivre.json'
import { TIPOS, type Passagem } from '../src/nucleo/fio'
import { lerCodigo } from '../src/nucleo/referencia'
import { textoDe } from '../src/nucleo/texto'
import type { Livro } from '../src/nucleo/tipos'
import { lerTrecho } from '../src/nucleo/trecho'

/**
 * Confere as passagens do Fio do dia: `npx tsx scripts/conferir-fio.ts <arquivo.json> [parte]`.
 * Com `parte`, o arquivo pode ter só alguns dos 90 dias. Mostra cada passagem com o texto da Bíblia Livre.
 */
const abertos = new Map<string, Livro>()
const capitulo = (l: string, c: number) => {
  if (!abertos.has(l)) abertos.set(l, JSON.parse(readFileSync(`public/biblia/blivre/${blivre.versao}/${l}.json`, 'utf8')))
  return abertos.get(l)!.capitulos[c - 1]
}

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
    ['toca em trecho bloqueado', bloqueios.some((b) => { const de = lerCodigo(b.ref)!; return de.l === t.l && de.c === t.c && t.vs.some((v) => v >= de.v && v <= (b.ate ?? de.v)) })],
    ['começa no meio de uma frase', !/^[“‘(]*\p{Lu}/u.test(textos[0] ?? '')],
    ['o versículo anterior não terminou a frase', !!antes && !/[.!?:][”’)]*$/.test(textoDe(antes))],
    ['o último versículo não termina a frase', !/[.!?][”’)]*( \(Selá\))?$/.test(textos.at(-1) ?? '')],
  ]
  return { erros: regras.filter(([, ruim]) => ruim).map(([nome]) => nome), texto: dentro.map((x, i) => `  ${x.v}${x.aviso ? ' [aviso]' : ''} ${textos[i]}`).join('\n') }
}

if (process.argv[1]?.endsWith('conferir-fio.ts')) {
  const lista: Passagem[] = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  let erros = 0
  for (const p of lista) {
    const r = falhasDaPassagem(p)
    erros += r.erros.length
    console.log(`${p.ref} em ${p.trecho} (${p.tipo})${r.erros.length ? ' ERRO: ' + r.erros.join('; ') : ''}\n${r.texto}\n`)
  }
  const refs = lista.map((p) => p.ref)
  if (!process.argv[3] && refs.join() !== dias.join()) console.log(++erros && 'ERRO: não são os 90 versículos do dia, na mesma ordem')
  console.log(`${lista.length} passagens, ${erros} erros`)
  process.exitCode = erros ? 1 : 0
}
