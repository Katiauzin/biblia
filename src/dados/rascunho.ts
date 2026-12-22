import type { Trecho } from '@/nucleo/trecho'
import { codigoTrecho, lerTrecho } from '@/nucleo/trecho'
import { anotar, banco, juntarTextos, type NotaAtual } from './banco'

/**
 * O que está sendo escrito agora, letra por letra. O banco do aparelho grava com um pequeno atraso, e o navegador
 * pode fechar a página antes. Este rascunho grava na hora e é recuperado quando o app abre de novo.
 * Cada aba tem os seus, um por trecho. Assim duas abas escrevendo não apagam o rascunho uma da outra.
 */
const CHAVE = 'graoagrao.rascunho'
const ABA = `${CHAVE}.${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`

/** A chave do que está sendo escrito nesta aba. */
let atual = ''
let preso = false

export function guardarRascunho(trecho: Trecho, texto: string, base: NotaAtual) {
  const ref = codigoTrecho(trecho)
  atual = `${ABA}.${ref}`
  // Sem nada novo não há o que recuperar. Um rascunho igual à anotação poderia trazê-la de volta depois de apagada.
  if (!texto.trim() || texto.trim() === base.texto) return largarRascunho()
  if (!preso) {
    preso = true
    // O cadeado abre sozinho quando a página fecha, mesmo de repente. É o sinal de que ninguém mais escreve aqui.
    void navigator.locks?.request(ABA, () => new Promise(() => {})).catch(() => {})
  }
  try {
    localStorage.setItem(atual, JSON.stringify({ ref, texto, base }))
  } catch {}
}

export function largarRascunho() {
  try {
    localStorage.removeItem(atual)
  } catch {}
}

function chaves(): string[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter((k) => k.startsWith(CHAVE))
  } catch {
    return []
  }
}

export interface Recuperado {
  trecho: Trecho
  /** O texto inteiro, quando ele não coube junto com a anotação que já existe. Não foi guardado. */
  sobra?: string
  /** Joga o rascunho fora. Só faz falta quando há sobra. */
  esquecer: () => void
}

/** Põe no lugar o que ficou por guardar quando uma aba fechou. O que ainda está sendo escrito em outra aba espera por ela. */
export async function recuperarRascunhos(aoVoltar: (r: Recuperado) => void) {
  await Promise.all(
    chaves().map((chave) => {
      const aba = chave.split('.').slice(0, 3).join('.')
      if (aba === ABA) return
      const fazer = async () => {
        const r = await recuperar(chave)
        if (r) aoVoltar(r)
      }
      return navigator.locks ? navigator.locks.request(aba, fazer) : fazer()
    }),
  )
}

async function recuperar(chave: string): Promise<Recuperado | null> {
  const esquecer = () => localStorage.removeItem(chave)
  const lido = localStorage.getItem(chave)
  if (lido === null) return null
  const r = abrir(lido)
  if (!r) {
    esquecer()
    return null
  }
  const { trecho, texto, base } = r
  const antes = await banco.notas.get(codigoTrecho(trecho)).catch(() => undefined)
  const fim = await anotar(trecho, texto, base)
  if (!fim) return antes && juntarTextos(antes.texto, texto.trim()) === null ? { trecho, sobra: texto, esquecer } : null
  esquecer()
  return fim.texto === antes?.texto ? null : { trecho, esquecer }
}

function abrir(lido: string): { trecho: Trecho; texto: string; base: NotaAtual } | null {
  try {
    const { ref, texto, base } = JSON.parse(lido)
    const trecho = lerTrecho(ref)
    return trecho && typeof texto === 'string' && typeof base.texto === 'string' ? { trecho, texto, base } : null
  } catch {
    return null
  }
}

/** Tira do aparelho todos os rascunhos. Devolve como trazê-los de volta. */
export function tirarRascunhos(): () => void {
  const tinha = chaves().map((k) => [k, localStorage.getItem(k)!])
  tinha.forEach(([k]) => localStorage.removeItem(k))
  return () => tinha.forEach(([k, v]) => localStorage.setItem(k, v))
}
