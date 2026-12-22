'use client'
import { useSyncExternalStore } from 'react'
import css from './Avisos.module.css'

interface Aviso {
  id: number
  texto: string
  acao?: { rotulo: string; fazer: () => void }
}

let passageiro: Aviso | null = null
let fixado: Aviso | null = null
let proximo = 1
const ouvintes = new Set<() => void>()
const mudou = () => ouvintes.forEach((f) => f())
export function fecharAviso(id: number) {
  if (passageiro?.id === id) passageiro = null
  if (fixado?.id === id) fixado = null
  mudou()
}

/**
 * Mensagem curta na base da tela. Com ação (como "Desfazer"), fica mais tempo. Um aviso novo troca o anterior.
 * O aviso fixo espera a pessoa: some enquanto outro aparece e volta depois.
 */
export function avisar(texto: string, acao?: Aviso['acao'], fixo = false): number {
  const id = proximo++
  if (fixo) fixado = { id, texto, acao }
  else passageiro = { id, texto, acao }
  mudou()
  if (!fixo) setTimeout(() => fecharAviso(id), acao ? 8000 : 3500)
  return id
}

export function Avisos() {
  const a = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => passageiro ?? fixado,
    () => null,
  )
  return (
    <div className={css.pilha} role="status">
      {a && (
        <div key={a.id} className={css.aviso}>
          <span>{a.texto}</span>
          {a.acao && (
            <button
              type="button"
              onClick={() => {
                a.acao!.fazer()
                fecharAviso(a.id)
              }}
            >
              {a.acao.rotulo}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
