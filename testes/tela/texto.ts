import { readFileSync } from 'node:fs'
import { acharVerso, textoDe } from '../../src/nucleo/texto'
import type { FichaExtra, Livro, Traducao, Versiculo } from '../../src/nucleo/tipos'
import type { IdVersao } from '../../src/nucleo/versoes'

const ficha = (id: IdVersao) => JSON.parse(readFileSync(`src/conteudo/${id}.json`, 'utf8')) as Traducao | FichaExtra

export const lerLivro = (l: string, id: IdVersao = 'blivre') => JSON.parse(readFileSync(`public/biblia/${id}/${ficha(id).versao}/${l}.json`, 'utf8')) as Livro
export const oVersiculo = (l: string, c: number, v: number, id?: IdVersao): Versiculo => acharVerso(lerLivro(l, id).capitulos[c - 1], v)!
/** Texto importado, para os testes nunca citarem um versículo de memória. */
export const versiculo = (l: string, c: number, v: number, id?: IdVersao): string => textoDe(oVersiculo(l, c, v, id))
