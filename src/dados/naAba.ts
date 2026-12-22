'use client'
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'

/** O que uma tela só conseguiu guardar na memória, porque o aparelho não deixou. Some ao fechar o app, e "Apagar tudo" também o leva. */
export const soNaMemoria = new Map<string, string>()

/**
 * Como useState, mas o valor sobrevive a ir ler na Bíblia e voltar, e a recarregar a página. Some ao fechar a aba.
 * Enquanto não leu o que estava guardado, devolve `undefined`: assim a tela não pisca com um jogo que não é o da pessoa.
 * `confere` recusa o que ficou de uma versão antiga do app.
 */
export function useNaAba<T>(chave: string, inicial: () => T, confere: (x: unknown) => x is T): [T | undefined, (x: SetStateAction<T>) => void, () => void] {
  const [valor, setValor] = useState<T>()
  const guardar = useCallback(
    (x: T) => {
      try {
        sessionStorage.setItem(chave, JSON.stringify(x))
      } catch {
        // Sem espaço ou bloqueado: o jogo segue, só não sobrevive a sair da tela.
      }
    },
    [chave],
  )
  useEffect(() => {
    let achado: unknown
    try {
      achado = JSON.parse(sessionStorage.getItem(chave) ?? 'null')
    } catch {
      achado = null
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só dá para ler o que está na aba depois de montar
    setValor(confere(achado) ? achado : inicial())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lê uma vez por chave
  }, [chave])
  const mudar = useCallback(
    (x: SetStateAction<T>) =>
      setValor((antes) => {
        const novo = typeof x === 'function' ? (x as (a: T) => T)(antes as T) : x
        guardar(novo)
        return novo
      }),
    [guardar],
  )
  const esquecer = useCallback(() => {
    try {
      sessionStorage.removeItem(chave)
    } catch {
      // nada a fazer
    }
  }, [chave])
  return [valor, mudar, esquecer]
}

/** Chama `f` uma vez, com o que a aba tinha quando a tela abriu. Serve para guardar de novo a partida completa: recarregar no instante em que ela termina corta a gravação no meio. */
export function useAoAbrir<T>(valor: T | undefined, f: (valor: T) => void) {
  const abriu = useRef(false)
  useEffect(() => {
    if (valor === undefined || abriu.current) return
    abriu.current = true
    f(valor)
  })
}
