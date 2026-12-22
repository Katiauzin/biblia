import { nivelDe } from './progresso'

/** Os níveis com nome: do campo até a casa, o caminho de um pano. Cada um libera um tecido novo. */
export const ETAPAS = ['No campo', 'Na roca', 'No tear', 'Na costura', 'Na casa'] as const

export interface NivelComNome {
  n: number
  nome: string
  etapa: (typeof ETAPAS)[number]
  /** O tecido que ele libera. Também é o que fica guardado quando a pessoa escolhe um. Nunca muda. */
  pano: string
}
const NOMES: [nome: string, pano: string][] = [
  ['Semente', 'semente'],
  ['Broto', 'broto'],
  ['Ramo', 'ramo'],
  ['Botão', 'botao'],
  ['Flor', 'flor'],
  ['Algodão', 'algodao'],
  ['Fibra', 'fibra'],
  ['Fio', 'fio'],
  ['Meada', 'meada'],
  ['Carretel', 'carretel'],
  ['Fuso', 'fuso'],
  ['Roca', 'roca'],
  ['Pente', 'pente'],
  ['Pedal', 'pedal'],
  ['Lançadeira', 'lancadeira'],
  ['Urdume', 'urdume'],
  ['Trama', 'trama'],
  ['Tecido', 'tecido'],
  ['Agulha', 'agulha'],
  ['Ponto', 'ponto'],
  ['Pesponto', 'pesponto'],
  ['Bainha', 'bainha'],
  ['Retalho', 'retalho'],
  ['Colcha', 'colcha'],
  ['Lenço', 'lenco'],
  ['Xale', 'xale'],
  ['Manto', 'manto'],
  ['Tapete', 'tapete'],
  ['Tenda', 'tenda'],
  ['Tapeçaria', 'tapecaria'],
]
export const NIVEIS_COM_NOME: readonly NivelComNome[] = NOMES.map(([nome, pano], i) => ({ n: i + 1, nome, pano, etapa: ETAPAS[Math.floor(i / 6)] }))
export const PANOS = NIVEIS_COM_NOME.map((x) => x.pano)
export const PANO_INICIAL = 'semente'
const ULTIMO = NIVEIS_COM_NOME.length

/** Depois do último nome, os números continuam: "Tapeçaria 2" é o nível 31. */
export function nomeDoNivel(n: number): string {
  const nome = NIVEIS_COM_NOME[Math.min(n, ULTIMO) - 1].nome
  return n > ULTIMO ? `${nome} ${n - ULTIMO + 1}` : nome
}

export interface Subida {
  nivel: number
  nome: string
  etapa: string
  pontos: number
  /** Quanto já andou neste nível, de 0 a 1. */
  parte: number
  falta: number
  /** O nome do próximo nível e o tecido que ele libera, se ainda houver um novo. */
  proximo: { nome: string; pano?: string }
}
export function subida(pontos: number): Subida {
  const { nivel, de, ate } = nivelDe(pontos)
  return {
    nivel,
    nome: nomeDoNivel(nivel),
    etapa: NIVEIS_COM_NOME[Math.min(nivel, ULTIMO) - 1].etapa,
    pontos,
    parte: (pontos - de) / (ate - de),
    falta: ate - pontos,
    proximo: { nome: nomeDoNivel(nivel + 1), ...(nivel < ULTIMO && { pano: NIVEIS_COM_NOME[nivel].pano }) },
  }
}

/** Os tecidos que a pessoa já pode usar. */
export const panosDe = (pontos: number) => PANOS.slice(0, nivelDe(pontos).nivel)
export const nivelDoPano = (pano: string) => PANOS.indexOf(pano) + 1
