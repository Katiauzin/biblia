/**
 * As versões da Bíblia que o app oferece, todas completas e de licença livre.
 * Aqui fica só o que as telas dizem de cada uma. O texto vem de public/biblia, e o que a licença pede está na tela Sobre.
 */
export const VERSOES = [
  {
    id: 'blivre',
    sigla: 'BLIVRE',
    nome: 'Bíblia Livre',
    curto: 'Bíblia Livre',
    frase: 'Fica perto das palavras do original, com “tu” e “vós”. É a que os jogos e a Trilha usam.',
    megas: 4.6,
  },
  {
    id: 'onbv',
    sigla: 'ONBV',
    nome: 'Biblica® Open Nova Bíblia Viva 2007',
    curto: 'Nova Bíblia Viva',
    frase: 'Conta o sentido do texto com palavras de hoje e frases fáceis de seguir.',
    megas: 5.1,
  },
  {
    id: 'bpm',
    sigla: 'BPM',
    nome: 'Bíblia Portuguesa Mundial',
    curto: 'Bíblia Portuguesa Mundial',
    frase: 'Fica perto do original, em português de hoje. Ainda é um rascunho em revisão, e alguma frase pode mudar.',
    megas: 4.7,
  },
] as const

export type IdVersao = (typeof VERSOES)[number]['id']
/** As que só vão para o aparelho quando a pessoa pede. */
export type IdExtra = Exclude<IdVersao, 'blivre'>

export const IDS_VERSOES = VERSOES.map((v) => v.id)
export const EXTRAS = VERSOES.filter((v): v is Extract<(typeof VERSOES)[number], { id: IdExtra }> => v.id !== 'blivre')
export const infoVersao = (id: IdVersao) => VERSOES.find((v) => v.id === id)!
export const tamanhoDa = (id: IdVersao) => `${infoVersao(id).megas.toLocaleString('pt-BR')} MB`
