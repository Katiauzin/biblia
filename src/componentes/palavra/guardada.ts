import { useCallback, useEffect, useState } from 'react'
import { DE_UMA_VEZ } from '@/dados/jogo'
import { soNaMemoria } from '@/dados/naAba'
import { diaCorrido } from '@/nucleo/calendario'
import { naGrade, type PalavraDoDia } from '@/nucleo/jogos'
import { LETRAS, PONTOS, PONTOS_TREINO, TENTATIVAS } from '@/nucleo/palavra'
import { lerTrecho } from '@/nucleo/trecho'

/** Uma palavra em jogo. À parte das listas de palavras, para o cartão não carregar todas. */
export interface Rodada extends PalavraDoDia {
  modo: 'dia' | 'treino'
  /** A hora da primeira letra. A palavra é a desse dia, mesmo depois da meia-noite. */
  em: number
  /** Sem acento, em maiúsculas. */
  tentativas: string[]
  /** O que está escrito e ainda não foi conferido. */
  letras: string
  /** O resultado está na tela. */
  vista: boolean
  /** O aparelho não deixou guardar os pontos. */
  naoGuardou?: boolean
}

export const CHAVE = 'graoagrao.palavra'
export const CHAVE_TREINO = `${CHAVE}.treino`

export const descobriu = (r: Rodada) => r.tentativas.at(-1) === naGrade(r.palavra)
export const completa = (r: Rodada) => descobriu(r) || r.tentativas.length >= TENTATIVAS
export const diaDe = (r: Rodada) => diaCorrido(new Date(r.em))
export function contas(r: Rodada) {
  const certas = descobriu(r) ? 1 : 0
  return { pontos: certas && (r.modo === 'dia' ? PONTOS[r.tentativas.length - 1] : PONTOS_TREINO), certas, total: 1 }
}

export function confere(x: unknown): x is Rodada {
  const r = x as Rodada | null
  return (
    (r?.modo === 'dia' || r?.modo === 'treino') &&
    Number.isFinite(r.em) &&
    typeof r.palavra === 'string' &&
    naGrade(r.palavra).length === LETRAS &&
    typeof r.ref === 'string' &&
    Boolean(lerTrecho(r.ref)?.vs.length) &&
    Array.isArray(r.tentativas) &&
    r.tentativas.length <= TENTATIVAS &&
    r.tentativas.every((t) => /^[A-Z]{5}$/.test(t)) &&
    typeof r.letras === 'string' &&
    /^[A-Z]{0,5}$/.test(r.letras) &&
    typeof r.vista === 'boolean'
  )
}

/** De outro dia, e não de agora há pouco. Só vale perguntar isto a quem chega à tela: quem está nela segue até o fim, mesmo que a meia-noite passe. */
export const ficouParaTras = (r: Rodada, agora = new Date()) => diaDe(r) !== diaCorrido(agora) && Math.abs(agora.getTime() - r.em) > DE_UMA_VEZ

/** A palavra do dia como ficou neste aparelho. Nula se ainda não começou ou se já é de outro dia. */
export function lerDoDia(): Rodada | null {
  try {
    const r: unknown = JSON.parse(soNaMemoria.get(CHAVE) ?? localStorage.getItem(CHAVE) ?? 'null')
    return confere(r) && r.modo === 'dia' && !ficouParaTras(r) ? r : null
  } catch {
    return null
  }
}

function guardarDoDia(r: Rodada | null) {
  const texto = r && JSON.stringify(r)
  try {
    if (texto) localStorage.setItem(CHAVE, texto)
    else localStorage.removeItem(CHAVE)
    soNaMemoria.delete(CHAVE)
  } catch {
    if (texto) soNaMemoria.set(CHAVE, texto)
    else soNaMemoria.delete(CHAVE)
  }
}

/**
 * A palavra do dia é uma só e fica no aparelho, não na aba: quem fecha o app no meio continua de onde estava.
 * Duas abas abertas andam juntas. Sem valor enquanto não leu.
 */
export function useDoDia(): [Rodada | null | undefined, (f: (r: Rodada | null) => Rodada | null) => void] {
  const [r, setR] = useState<Rodada | null>()
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só dá para ler o que está no aparelho depois de montar
    setR(lerDoDia())
    const outraAba = (e: StorageEvent) => void ((e.key === CHAVE || e.key === null) && setR(lerDoDia()))
    addEventListener('storage', outraAba)
    return () => removeEventListener('storage', outraAba)
  }, [])
  const mudar = useCallback(
    (f: (r: Rodada | null) => Rodada | null) =>
      setR((antes) => {
        const novo = f(antes ?? null)
        guardarDoDia(novo)
        return novo
      }),
    [],
  )
  return [r, mudar]
}
