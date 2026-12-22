import { readFileSync } from 'node:fs'
import { acharVerso, textoDe } from '../../src/nucleo/texto'
import type { Livro, Traducao } from '../../src/nucleo/tipos'

const { versao } = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as Traducao

/** Texto importado, para os testes nunca citarem um versículo de memória. */
export function versiculo(l: string, c: number, v: number): string {
  const livro = JSON.parse(readFileSync(`public/biblia/blivre/${versao}/${l}.json`, 'utf8')) as Livro
  return textoDe(acharVerso(livro.capitulos[c - 1], v)!)
}
