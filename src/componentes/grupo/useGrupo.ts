'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { perguntasVistas } from '@/dados/jogo'
import { soNaMemoria } from '@/dados/naAba'
import { lerMontagem, lerPartida, novaPartida, paraGuardar, responder, type Montagem, type Partida } from '@/nucleo/grupo'
import type { Pergunta } from '@/nucleo/perguntas'
import perguntas from '../../../conteudo/perguntas.json'

export const BANCO = perguntas as Pergunta[]

const CHAVE = 'graoagrao.grupo'
/** Fica na aba enquanto a partida está aberta: quem recarrega ou volta da leitura cai direto nela. */
const ABERTA = 'graoagrao.grupo.aberta'

interface Guardado {
  montagem: Montagem
  partida: Partida | null
  /** As perguntas que o grupo já respondeu e quando, para a próxima partida trazer outras. */
  vistas: Record<string, number>
}

function ler(): Guardado {
  let x: { montagem?: unknown; partida?: unknown; vistas?: unknown } | null = null
  try {
    x = JSON.parse(soNaMemoria.get(CHAVE) ?? localStorage.getItem(CHAVE) ?? 'null')
  } catch {
    // Bloqueado ou estragado: começa do zero.
  }
  const vistas = Object.entries(Object(x?.vistas)).filter((v): v is [string, number] => typeof v[1] === 'number')
  return { montagem: lerMontagem(x?.montagem), partida: lerPartida(x?.partida, BANCO), vistas: Object.fromEntries(vistas) }
}

function salvar({ partida, ...resto }: Guardado) {
  const texto = JSON.stringify({ ...resto, partida: partida && paraGuardar(partida) })
  try {
    localStorage.setItem(CHAVE, texto)
    soNaMemoria.delete(CHAVE)
    return true
  } catch {
    // A partida ainda sobrevive a ir ler e voltar.
    soNaMemoria.set(CHAVE, texto)
    return false
  }
}

const naAba = {
  ler: () => {
    try {
      return sessionStorage.getItem(ABERTA) !== null
    } catch {
      return soNaMemoria.has(CHAVE)
    }
  },
  mudar: (aberta: boolean) => {
    try {
      if (aberta) sessionStorage.setItem(ABERTA, '1')
      else sessionStorage.removeItem(ABERTA)
    } catch {
      // Sem isto, a tela só pergunta se é para continuar.
    }
  },
}

/** A partida em grupo, guardada no aparelho a cada passo. Nada daqui entra no progresso da pessoa. */
export function useGrupo() {
  const [guardado, setGuardado] = useState<Guardado>()
  const [aberta, setAberta] = useState(false)
  const [guarda, setGuarda] = useState(true)
  const atual = useRef<Guardado>(null)

  useEffect(() => {
    const g = ler()
    atual.current = g
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só dá para ler o aparelho depois de montar
    setGuardado(g)
    setAberta(Boolean(g.partida) && naAba.ler())
  }, [])

  const mudar = useCallback((parte: Partial<Guardado>) => {
    const g = { ...atual.current!, ...parte }
    atual.current = g
    setGuardado(g)
    setGuarda(salvar(g))
  }, [])

  const abrir = useCallback((sim: boolean) => {
    naAba.mudar(sim)
    setAberta(sim)
  }, [])

  const comecar = async (montagem: Montagem) => {
    const vistas = await perguntasVistas()
    for (const [id, em] of Object.entries(atual.current!.vistas)) vistas.set(id, Math.max(em, vistas.get(id) ?? 0))
    mudar({ montagem, partida: novaPartida(BANCO, { ...montagem, equipes: montagem.nomes.slice(0, montagem.quantas) }, vistas) })
    abrir(true)
  }

  /** Guarda também que a pergunta apareceu. */
  const responderCom = (escolha: number | null, id: string) =>
    mudar({ partida: responder(atual.current!.partida!, escolha), vistas: { ...atual.current!.vistas, [id]: Date.now() } })

  return { guardado, aberta, guarda, mudar, abrir, comecar, responder: responderCom }
}
