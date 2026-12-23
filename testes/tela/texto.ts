import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { LIVROS } from '../../src/nucleo/livros'
import { acharVerso, textoDe } from '../../src/nucleo/texto'
import type { FichaExtra, Livro, Traducao, Versiculo } from '../../src/nucleo/tipos'
import { BASE, type IdVersao, infoVersao } from '../../src/nucleo/versoes'

const lerFicha = <T>(id: IdVersao) => JSON.parse(readFileSync(`src/conteudo/${id}.json`, 'utf8')) as T
/** A ficha da versão principal: os livros, os versículos de cada capítulo e o número do texto. */
export const TRADUCAO = lerFicha<Traducao>(BASE)
/** Como as telas chamam a versão principal: `sigla`, `nome` inteiro e `curto`. */
export const DA_BASE = infoVersao(BASE)
/** O endereço dos livros de uma versão, para o teste segurar ou cortar a internet só deles. */
export const livrosDa = (id: IdVersao = BASE, livro = '*') => `**/biblia/${id}/*/${livro}.json`

export const lerLivro = (l: string, id: IdVersao = BASE) => JSON.parse(readFileSync(`public/biblia/${id}/${lerFicha<Traducao | FichaExtra>(id).versao}/${l}.json`, 'utf8')) as Livro
export const oVersiculo = (l: string, c: number, v: number, id?: IdVersao): Versiculo => acharVerso(lerLivro(l, id).capitulos[c - 1], v)!
/** Texto importado, para os testes nunca citarem um versículo de memória. */
export const versiculo = (l: string, c: number, v: number, id?: IdVersao): string => textoDe(oVersiculo(l, c, v, id))

/** O versículo mais curto e o mais comprido de uma versão, para as telas serem medidas com o texto que mais aperta. */
export function extremos(id: IdVersao = BASE) {
  const todos = LIVROS.flatMap(({ id: l }) => lerLivro(l, id).capitulos.flatMap((cap, i) => cap.versos.map((x) => ({ l, c: i + 1, v: x.v, texto: textoDe(x) }))))
    .filter((x) => x.texto)
    .sort((a, b) => a.texto.length - b.texto.length)
  return { curto: todos[0], comprido: todos.at(-1)! }
}

/**
 * Nenhuma versão do app une versículos hoje, mas outra pode trazer um bloco como o "18-19", e a leitura sabe mostrar.
 * Entrega o livro com o versículo `v` e o de baixo em um bloco só, e devolve o texto dele. O arquivo fica do mesmo tamanho: outro, o app não aceita.
 */
export async function comBloco(page: Page, l: string, c: number, v: number): Promise<string> {
  const livro = lerLivro(l)
  const { versos } = livro.capitulos[c - 1]
  const i = versos.findIndex((x) => x.v === v)
  const bloco: Versiculo = { v, ate: v + 1, p: [...versos[i].p, ' ', ...versos[i + 1].p] }
  versos.splice(i, 2, bloco)
  const body = Buffer.alloc(TRADUCAO.livros.find((x) => x.id === l)!.bytes, ' ')
  body.write(JSON.stringify(livro))
  await page.context().route(livrosDa(BASE, l), (r) => r.fulfill({ contentType: 'application/json', body }))
  return textoDe(bloco)
}
