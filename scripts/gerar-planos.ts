/**
 * Põe em cada dia dos planos os minutos de leitura, pelo número de palavras da versão principal. Grava src/conteudo/planos.json.
 * A divisão em dias é fixa: quem já segue um plano não pode ver a leitura de amanhã mudar porque o texto mudou.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { Plano } from '../src/nucleo/planos'
import { pesosDasPalavras, textoDe } from '../src/nucleo/texto'
import type { Livro, Traducao } from '../src/nucleo/tipos'
import { lerTrecho, versosDoTrecho } from '../src/nucleo/trecho'
import { BASE } from '../src/nucleo/versoes'

const ARQUIVO = 'src/conteudo/planos.json'
const POR_MINUTO = 180
const ficha = JSON.parse(readFileSync(`src/conteudo/${BASE}.json`, 'utf8')) as Traducao
const livros = new Map(ficha.livros.map((f) => [f.id, JSON.parse(readFileSync(`public/biblia/${BASE}/${ficha.versao}/${f.id}.json`, 'utf8')) as Livro]))

const palavras = (t: string) => {
  const { l, c, vs } = lerTrecho(t)!
  const cap = livros.get(l)!.capitulos[c - 1]
  return (vs.length ? versosDoTrecho(cap, { l, c, vs }) : cap.versos).reduce((s, v) => s + pesosDasPalavras(textoDe(v)).length, 0)
}

export const comMinutos = (planos: readonly Plano[]): Plano[] =>
  planos.map((p) => ({ ...p, dias: p.dias.map(({ t }) => ({ t, m: Math.max(1, Math.round(t.reduce((s, x) => s + palavras(x), 0) / POR_MINUTO)) })) }))

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const planos = comMinutos(JSON.parse(readFileSync(ARQUIVO, 'utf8')) as Plano[])
  writeFileSync(ARQUIVO, `${JSON.stringify(planos)}\n`)
  for (const p of planos) {
    const m = p.dias.map((d) => d.m)
    console.log(p.id, p.dias.length, 'dias, de', Math.min(...m), 'a', Math.max(...m), 'min, média', (m.reduce((a, b) => a + b) / m.length).toFixed(1))
  }
}
