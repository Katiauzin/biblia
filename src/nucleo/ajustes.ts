import { PANO_INICIAL, PANOS } from './niveis'
import { limparNome } from './sala'
import { IDS_VERSOES, type IdVersao } from './versoes'

/** A parte dos ajustes que não depende do navegador. */

export interface Ajustes {
  tema: 'auto' | 'claro' | 'escuro'
  /** Tamanho da letra da leitura, em pixels. */
  letra: number
  /** Texto corrido em vez de um versículo por linha. */
  corrido: boolean
  /** Mostra os sinais das notas do tradutor no meio do texto. */
  notas: boolean
  /** `auto` segue o ajuste do aparelho. */
  animacoes: 'auto' | 'reduzir'
  voz: 0.8 | 1 | 1.25
  /** Como a pessoa aparece para os amigos em uma sala. Vazio até ela escolher. */
  apelido: string
  /** O tecido que ela escolheu, de src/nucleo/niveis.ts. */
  pano: string
  /** A versão da Bíblia em que ela lê e busca. */
  versao: IdVersao
  /** Os sons dos jogos, de src/dados/som.ts. */
  sons: boolean
}

export const PADRAO: Ajustes = { tema: 'auto', letra: 20, corrido: false, notas: true, animacoes: 'auto', voz: 1, apelido: '', pano: PANO_INICIAL, versao: 'blivre', sons: true }
export const LETRA_MIN = 16
export const LETRA_MAX = 34
export const CHAVE_AJUSTES = 'graoagrao.ajustes'

/** Aceita só valores conhecidos. Serve também para o que vem de um backup. */
export function limparAjustes(x: unknown): Ajustes {
  const o = (typeof x === 'object' && x ? x : {}) as Record<string, unknown>
  const um = <T,>(v: unknown, lista: readonly T[], padrao: T) => (lista.includes(v as T) ? (v as T) : padrao)
  const n = typeof o.letra === 'number' && Number.isFinite(o.letra) ? Math.round(o.letra) : PADRAO.letra
  return {
    tema: um(o.tema, ['auto', 'claro', 'escuro'] as const, PADRAO.tema),
    letra: Math.min(LETRA_MAX, Math.max(LETRA_MIN, n)),
    corrido: um(o.corrido, [true, false], PADRAO.corrido),
    notas: um(o.notas, [true, false], PADRAO.notas),
    animacoes: um(o.animacoes, ['auto', 'reduzir'] as const, PADRAO.animacoes),
    voz: um(o.voz, [0.8, 1, 1.25] as const, PADRAO.voz),
    apelido: limparNome(o.apelido),
    pano: um(o.pano, PANOS, PADRAO.pano),
    versao: um(o.versao, IDS_VERSOES, PADRAO.versao),
    sons: um(o.sons, [true, false], PADRAO.sons),
  }
}

/** Roda no <head>, antes da primeira pintura, para o tema não piscar. */
export const PARTIDA = `(function(){try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(CHAVE_AJUSTES)})||'{}')}catch(e){a={}}a=a||{};var h=document.documentElement,q=function(x){return matchMedia(x).matches},e=a.tema==='escuro'||(a.tema!=='claro'&&q('(prefers-color-scheme: dark)'));h.dataset.tema=e?'escuro':'claro';h.dataset.calmo=String(a.animacoes==='reduzir'||q('(prefers-reduced-motion: reduce)'));var n=Number(a.letra);if(n>=${LETRA_MIN}&&n<=${LETRA_MAX})h.style.setProperty('--letra',n+'px')})()`
