/**
 * As versões da Bíblia que o app oferece, todas completas e de licença livre.
 * Aqui fica só o que as telas dizem de cada uma. O texto vem de public/biblia, e o que a licença pede está na tela Sobre.
 */
export const VERSOES = [
  {
    id: 'onbv',
    sigla: 'ONBV',
    nome: 'Biblica® Open Nova Bíblia Viva 2007',
    curto: 'Nova Bíblia Viva',
    frase: 'Conta o sentido do texto com palavras de hoje e frases fáceis de seguir. É a que os jogos e a Trilha usam.',
    megas: 5.1,
  },
  {
    id: 'bpm',
    sigla: 'BPM',
    nome: 'Bíblia Portuguesa Mundial',
    curto: 'Bíblia Portuguesa Mundial',
    frase: 'Fica perto do original, em português de hoje. Ainda é um rascunho, com sinais de tradução feita por inteligência artificial.',
    megas: 4.7,
  },
] as const

export type IdVersao = (typeof VERSOES)[number]['id']
/** A versão em que o app se apoia: desce sozinha para o aparelho, e nela foram conferidos os jogos, a Trilha e o versículo do dia. */
export const BASE = 'onbv' satisfies IdVersao
/** As que só vão para o aparelho quando a pessoa pede. */
export type IdExtra = Exclude<IdVersao, typeof BASE>

export const IDS_VERSOES = VERSOES.map((v) => v.id)
export const EXTRAS = VERSOES.filter((v): v is Extract<(typeof VERSOES)[number], { id: IdExtra }> => v.id !== BASE)
export const infoVersao = (id: IdVersao) => VERSOES.find((v) => v.id === id)!
export const tamanhoDa = (id: IdVersao) => `${infoVersao(id).megas.toLocaleString('pt-BR')} MB`
