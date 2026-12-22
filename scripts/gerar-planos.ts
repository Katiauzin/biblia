/** Reparte os planos de leitura em dias parecidos, pelo número de palavras. Grava src/conteudo/planos.json. */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { infoLivro } from '../src/nucleo/livros'
import { repartir, type DiaDoPlano, type Plano } from '../src/nucleo/planos'
import { pesosDasPalavras, textoDe } from '../src/nucleo/texto'
import type { Livro, Traducao } from '../src/nucleo/tipos'
import { lerTrecho, versosDoTrecho } from '../src/nucleo/trecho'

const POR_MINUTO = 180
const ficha = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao
const livros = new Map(ficha.livros.map((f) => [f.id, JSON.parse(readFileSync(`public/biblia/blivre/${ficha.versao}/${f.id}.json`, 'utf8')) as Livro]))

const palavras = (t: string) => {
  const { l, c, vs } = lerTrecho(t)!
  const cap = livros.get(l)!.capitulos[c - 1]
  return (vs.length ? versosDoTrecho(cap, { l, c, vs }) : cap.versos).reduce((s, v) => s + pesosDasPalavras(textoDe(v)).length, 0)
}
const capitulos = (ids: string[]) => ids.flatMap((id) => livros.get(id)!.capitulos.map((_, i) => `${id}.${i + 1}`))
const dia = (t: string[]): DiaDoPlano => ({ t, m: Math.max(1, Math.round(t.reduce((s, x) => s + palavras(x), 0) / POR_MINUTO)) })

function dividir(t: string[], n: number): DiaDoPlano[] {
  let i = 0
  return repartir(t.map(palavras), n).map((q) => dia(t.slice(i, (i += q))))
}

export function gerarPlanos(): Plano[] {
  const todos = ficha.livros.map((f) => f.id)
  const novo = todos.filter((id) => infoLivro(id)!.testamento === 'NT')
  // O Salmo 119 é o único capítulo que se divide: sozinho, ele encheria um dia inteiro.
  const salmos = capitulos(['PSA']).flatMap((t) => (t === 'PSA.119' ? ['PSA.119.1-88', 'PSA.119.89-176'] : [t]))
  const proverbios = capitulos(['PRO'])
  return [
    { id: 'ano', dias: dividir(capitulos(todos), 365) },
    { id: 'nt90', dias: dividir(capitulos(novo), 90) },
    { id: 'salmos30', dias: dividir(salmos, 30).map((d, i) => dia([...d.t, proverbios[i], ...(i === 29 ? [proverbios[30]] : [])])) },
  ]
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const planos = gerarPlanos()
  writeFileSync('src/conteudo/planos.json', `${JSON.stringify(planos)}\n`)
  for (const p of planos) {
    const m = p.dias.map((d) => d.m)
    console.log(p.id, p.dias.length, 'dias, de', Math.min(...m), 'a', Math.max(...m), 'min, média', (m.reduce((a, b) => a + b) / m.length).toFixed(1))
  }
}
