/**
 * Gera src/conteudo/palavras-aceitas.json: as palavras de 5 letras que a Palavra do dia aceita como tentativa.
 * Vêm do texto de todas as Bíblias em conteudo/fontes e da lista do próprio jogo. Só entram na conferência: nenhuma aparece na tela.
 * Uso: npx tsx scripts/montar-palavras.ts
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'
import { naGrade, type PalavraDoDia } from '../src/nucleo/jogos'
import { LETRAS } from '../src/nucleo/palavra'

const RAIZ = join(fileURLToPath(import.meta.url), '../..')

/** O texto de um livro em USFM, sem cabeçalho, notas e marcadores. */
export const textoCorrido = (usfm: string) =>
  usfm
    .replace(/^\\(?:id|ide|h|toc\d|mt\d?)\b.*$/gm, ' ')
    .replace(/\\(f|x|rq)\b.*?\\\1\*/gs, ' ')
    .replace(/\\\+?[a-z]+\d?\*?/g, ' ')

/** As palavras de 5 letras, sem acento. De “chamá-lo” fica de fora “chamá”, que sozinha não é palavra. */
export function deCincoLetras(texto: string): string[] {
  return [...texto.matchAll(/\p{L}+(?:-\p{L}+)*/gu)].flatMap(([p]) => {
    const pedacos = p.split('-')
    if (pedacos.length > 1 && /[áâéêíóô]$/i.test(pedacos[0])) pedacos.shift()
    return pedacos.map(naGrade).filter((x, i) => x.length === LETRAS && [...pedacos[i].normalize('NFC')].length === LETRAS)
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fontes = join(RAIZ, 'conteudo/fontes')
  const aceitas = new Set((JSON.parse(readFileSync(join(RAIZ, 'conteudo/jogos/palavras.json'), 'utf8')) as PalavraDoDia[]).map((x) => naGrade(x.palavra)))
  for (const pasta of readdirSync(fontes))
    for (const zip of readdirSync(join(fontes, pasta)).filter((x) => x.endsWith('.zip')))
      for (const [nome, bytes] of Object.entries(unzipSync(readFileSync(join(fontes, pasta, zip))))) if (nome.endsWith('.usfm')) deCincoLetras(textoCorrido(strFromU8(bytes))).forEach((x) => aceitas.add(x))
  writeFileSync(join(RAIZ, 'src/conteudo/palavras-aceitas.json'), JSON.stringify([...aceitas].sort()) + '\n')
  console.log(`${aceitas.size} palavras aceitas`)
}
