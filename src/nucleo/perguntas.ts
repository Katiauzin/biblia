export const TEMAS = ['personagens', 'milagres', 'parabolas', 'reis', 'profetas', 'vida-de-jesus', 'cartas'] as const
export type Tema = (typeof TEMAS)[number]
export const NOME_DO_TEMA: Record<Tema, string> = {
  personagens: 'Personagens',
  milagres: 'Milagres',
  parabolas: 'Parábolas',
  reis: 'Reis',
  profetas: 'Profetas',
  'vida-de-jesus': 'Vida de Jesus',
  cartas: 'Cartas',
}

export const NIVEIS = ['facil', 'medio', 'dificil'] as const
export type Nivel = (typeof NIVEIS)[number]
export const NOME_DO_NIVEL: Record<Nivel, string> = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' }

export interface Pergunta {
  /** Nunca muda nem é reaproveitado: as respostas da pessoa ficam guardadas por ele. */
  id: string
  tema: Tema
  nivel: Nivel
  pergunta: string
  alternativas: readonly string[]
  /** Igual, letra por letra, a uma das alternativas. */
  resposta: string
  explicacao: string
  /** Código do trecho, como GEN.6.13-14. É para onde "Ler na Bíblia" leva. */
  referencia: string
  /** Pedaço do texto da Nova Bíblia Viva, dentro da referência, que comprova a resposta. */
  evidencia: string
  /** O que a pergunta cobra, em poucas palavras. Duas perguntas nunca cobram o mesmo fato. */
  fato: string
}
