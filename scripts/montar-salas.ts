/** Junta o conteúdo dos jogos em perguntas prontas para a sala online. A certa vem sempre em primeiro. Uso: npm run salas */
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { comVao, palavrasDe } from '../src/nucleo/jogos'
import type { Pergunta } from '../src/nucleo/perguntas'
import { lerTrecho, nomeTrecho } from '../src/nucleo/trecho'
import type { Pronta } from '../src/servidor/salas'
import { lerJogos, textoDaRef } from './conferir-jogos'

const ARQUIVO = 'src/conteudo/salas.json'
/** Uma fala solta: sem a vírgula nem as aspas que sobraram nas pontas. */
export const falaSolta = (ref: string, de: number, ate: number) =>
  palavrasDe(textoDaRef(ref))
    .slice(de, ate + 1)
    .join(' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}?!]+$/gu, '')
    .replace(/^\p{L}/u, (l) => l.toUpperCase())

export function montarSalas(): Pronta[] {
  const j = lerJogos()
  return [
    ...(JSON.parse(readFileSync('conteudo/perguntas.json', 'utf8')) as Pergunta[]).map(
      (p): Pronta => ({ id: p.id, tipo: 'quiz', nivel: p.nivel, pergunta: p.pergunta, alternativas: [p.resposta, ...p.alternativas.filter((a) => a !== p.resposta)], explicacao: p.explicacao, ref: p.referencia }),
    ),
    ...(j.afirmacoes ?? []).map((x): Pronta => ({ id: `vf-${x.id}`, tipo: 'vf', nivel: x.nivel, pergunta: x.texto, alternativas: x.verdade ? ['Verdadeiro', 'Falso'] : ['Falso', 'Verdadeiro'], explicacao: x.explicacao, ref: x.ref })),
    ...(j.falas ?? []).map((x): Pronta => ({ id: `disse-${x.id}`, tipo: 'disse', nivel: x.nivel, pergunta: 'Quem disse?', texto: falaSolta(x.ref, x.de, x.ate), alternativas: [x.quem, ...x.outros], explicacao: x.contexto, ref: x.ref })),
    ...(j.personagens ?? []).map((x): Pronta => ({ id: `quem-${x.id}`, tipo: 'quem', nivel: 'medio', pergunta: 'Quem sou eu?', dicas: x.dicas.map((d) => d.texto), alternativas: [x.nome, ...x.outros.slice(0, 3)], explicacao: x.resumo, ref: x.dicas.at(-1)!.ref })),
    ...(j.lacunas ?? []).map((x): Pronta => {
      const { antes, depois } = comVao(textoDaRef(x.ref), x.i)
      return { id: `lacuna-${x.id}`, tipo: 'lacuna', nivel: x.nivel, pergunta: 'Que palavra completa o versículo?', texto: `${antes}____${depois}`, alternativas: [x.palavra, ...x.outras], explicacao: `A palavra é “${x.palavra}”, em ${nomeTrecho(lerTrecho(x.ref)!)}.`, ref: x.ref }
    }),
  ]
}

export const comoArquivo = (l: Pronta[]) => `[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const l = montarSalas()
  writeFileSync(ARQUIVO, comoArquivo(l))
  console.log(`${l.length} perguntas prontas em ${ARQUIVO}`)
}
