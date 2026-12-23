import { diaCorrido } from './calendario'
import type { DiaAtivo, Leitura } from './guardados'
import { LIVROS } from './livros'
import { TEMAS, type Tema } from './perguntas'

export const PONTOS_CAPITULO = 10

/** Pontos em que o nível começa: 0, 100, 300, 600, 1.000... Cada nível pede um pouco mais que o anterior. */
export const inicioDoNivel = (n: number) => 50 * n * (n - 1)

export function nivelDe(pontos: number): { nivel: number; de: number; ate: number } {
  let nivel = 1
  while (inicioDoNivel(nivel + 1) <= pontos) nivel++
  return { nivel, de: inicioDoNivel(nivel), ate: inicioDoNivel(nivel + 1) }
}

/** Acertos por tema, só dos temas em que a pessoa já respondeu. */
export function porTema(respostas: Iterable<{ tema: Tema; certa: boolean }>): { tema: Tema; certas: number; total: number }[] {
  const m = new Map(TEMAS.map((tema) => [tema, { tema, certas: 0, total: 0 }]))
  for (const r of respostas) {
    const x = m.get(r.tema)
    if (!x) continue
    x.total++
    if (r.certa) x.certas++
  }
  return [...m.values()].filter((x) => x.total)
}

/** Os dias em que a pessoa terminou capítulos, com a hora do primeiro de cada dia. Para o que foi guardado antes de o app contar os dias. */
export function diasDasLeituras(leituras: readonly Leitura[]): DiaAtivo[] {
  const dias = new Map<number, DiaAtivo>()
  for (const { em } of leituras) {
    const dia = diaCorrido(new Date(em))
    if (em < (dias.get(dia)?.em ?? Infinity)) dias.set(dia, { dia, em })
  }
  return [...dias.values()].sort((a, b) => a.dia - b.dia)
}

/** Livros lidos por inteiro, a partir dos capítulos lidos (GEN.1) e do total de capítulos de cada livro. */
export function livrosLidos(capitulos: Iterable<string>, totais: ReadonlyMap<string, number>): string[] {
  const n = new Map<string, number>()
  for (const c of new Set(capitulos)) {
    const l = c.split('.')[0]
    n.set(l, (n.get(l) ?? 0) + 1)
  }
  return LIVROS.filter((l) => (n.get(l.id) ?? 0) >= (totais.get(l.id) ?? Infinity)).map((l) => l.id)
}

/** Tudo o que as medalhas olham. Só números que nunca diminuem, para nenhuma medalha ser perdida. */
export interface Feitos {
  capitulos: number
  livros: readonly string[]
  dias: number
  maiorSequencia: number
  certas: number
  /** Perguntas diferentes já respondidas. */
  perguntas: number
  desafios: number
  /** Jogos diferentes já terminados, com o quiz. */
  jogos: number
  /** Lições diferentes da Trilha, sem as revisões. */
  licoes: number
  /** Dias em que fez as três missões. */
  missoes: number
  /** Partidas com amigos pela internet. */
  salas: number
  /** Palavras do dia descobertas. */
  palavras: number
  /** Vezes em que descobriu o personagem com uma ou duas dicas. */
  comPoucasDicas: number
  planos: number
  anotacoes: number
}

export interface Medalha {
  id: string
  nome: string
  como: string
  /** Quanto já fez e quanto é preciso. */
  conta: (f: Feitos) => [feito: number, meta: number]
  /** O tamanho de cada passo que falta, perto de um capítulo, uma lição ou uma partida, que valem 1. Decide só a ordem das próximas. */
  peso?: number
}

const EVANGELHOS = ['MAT', 'MRK', 'LUK', 'JHN']
const NOVO = LIVROS.filter((l) => l.testamento === 'NT').map((l) => l.id)
const quantos = (f: Feitos, ids: readonly string[]) => f.livros.filter((l) => ids.includes(l)).length

export const MEDALHAS: readonly Medalha[] = [
  { id: 'primeiro-fio', nome: 'Primeiro fio', como: 'Leia um capítulo', conta: (f) => [f.capitulos, 1] },
  { id: 'primeira-licao', nome: 'Primeira lição', como: 'Termine uma lição da Trilha', conta: (f) => [f.licoes, 1] },
  { id: 'novelo', nome: 'Novelo', como: 'Leia 25 capítulos', conta: (f) => [f.capitulos, 25] },
  { id: 'tear', nome: 'Tear', como: 'Leia 150 capítulos', conta: (f) => [f.capitulos, 150] },
  { id: 'primeiro-livro', nome: 'Primeiro livro', como: 'Leia um livro inteiro', peso: 20, conta: (f) => [f.livros.length, 1] },
  { id: 'evangelhos', nome: 'Os quatro evangelhos', como: 'Leia Mateus, Marcos, Lucas e João', peso: 20, conta: (f) => [quantos(f, EVANGELHOS), 4] },
  { id: 'novo-testamento', nome: 'Novo Testamento', como: 'Leia os 27 livros do Novo Testamento', peso: 10, conta: (f) => [quantos(f, NOVO), 27] },
  { id: 'biblia-inteira', nome: 'A Bíblia inteira', como: 'Leia os 66 livros', peso: 18, conta: (f) => [f.livros.length, 66] },
  { id: 'plano', nome: 'Plano completo', como: 'Termine um plano de leitura', peso: 30, conta: (f) => [f.planos, 1] },
  { id: 'sete-dias', nome: 'Sete dias', como: 'Chegue a uma sequência de 7 dias', conta: (f) => [f.maiorSequencia, 7] },
  // Para quem só lê aos domingos: nunca faz sequência, e chega lá do mesmo jeito.
  { id: 'aos-poucos', nome: 'Aos poucos', como: 'Leia ou jogue em 7 dias, seguidos ou não', conta: (f) => [f.dias, 7] },
  { id: 'trinta-dias', nome: 'Trinta dias', como: 'Chegue a uma sequência de 30 dias', conta: (f) => [f.maiorSequencia, 30] },
  { id: 'cem-dias', nome: 'Cem dias', como: 'Leia ou jogue em 100 dias diferentes', conta: (f) => [f.dias, 100] },
  { id: 'anotacoes', nome: 'De próprio punho', como: 'Escreva 10 anotações', conta: (f) => [f.anotacoes, 10] },
  { id: 'cinquenta-certas', nome: 'Boa memória', como: 'Acerte 50 perguntas no quiz', peso: 0.2, conta: (f) => [f.certas, 50] },
  { id: 'todas-as-perguntas', nome: 'Pergunta por pergunta', como: 'Responda 150 perguntas diferentes', peso: 0.2, conta: (f) => [f.perguntas, 150] },
  { id: 'desafios', nome: 'Dez desafios', como: 'Faça o desafio do dia 10 vezes', conta: (f) => [f.desafios, 10] },
  { id: 'poucas-dicas', nome: 'Bom de dicas', como: 'Descubra 5 personagens com até duas dicas', peso: 2, conta: (f) => [f.comPoucasDicas, 5] },
  { id: 'todos-os-jogos', nome: 'De tudo um pouco', como: 'Termine uma partida de 8 jogos diferentes', conta: (f) => [f.jogos, 8] },
  { id: 'caixa-de-costura', nome: 'Caixa de costura', como: 'Termine uma partida de 13 jogos diferentes', conta: (f) => [f.jogos, 13] },
  { id: 'meia-trilha', nome: 'Meia Trilha', como: 'Termine 30 lições', conta: (f) => [f.licoes, 30] },
  { id: 'trilha-inteira', nome: 'A Trilha inteira', como: 'Termine as 60 lições', conta: (f) => [f.licoes, 60] },
  { id: 'dez-missoes', nome: 'Três de três', como: 'Faça as três missões do dia em 10 dias', peso: 2, conta: (f) => [f.missoes, 10] },
  { id: 'com-amigos', nome: 'Boa companhia', como: 'Jogue uma partida com amigos pela internet', peso: 9, conta: (f) => [f.salas, 1] },
  { id: 'palavras-do-dia', nome: 'Palavra por palavra', como: 'Descubra 10 palavras do dia', conta: (f) => [f.palavras, 10] },
]

export const conquistadas = (f: Feitos) => MEDALHAS.filter((m) => m.conta(f)[0] >= m.conta(f)[1]).map((m) => m.id)
