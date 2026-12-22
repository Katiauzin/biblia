'use client'
import { useSyncExternalStore } from 'react'
import css from './Avisos.module.css'

interface Aviso {
  id: number
  texto: string
  acao?: { rotulo: string; fazer: () => void }
}

const NENHUM: Aviso[] = []
let lista: Aviso[] = NENHUM
let proximo = 1
const ouvintes = new Set<() => void>()
const mudar = (l: Aviso[]) => {
  lista = l
  ouvintes.forEach((f) => f())
}
export const fecharAviso = (id: number) => mudar(lista.filter((a) => a.id !== id))

/** Mensagem curta na base da tela. Com ação (como "Desfazer"), fica mais tempo. Um aviso novo troca o anterior. */
export function avisar(texto: string, acao?: Aviso['acao'], fixo = false): number {
  const id = proximo++
  mudar([{ id, texto, acao }])
  if (!fixo) setTimeout(() => fecharAviso(id), acao ? 8000 : 3500)
  return id
}

export function Avisos() {
  const avisos = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => lista,
    () => NENHUM,
  )
  return (
    <div className={css.pilha} role="status">
      {avisos.map((a) => (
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
      ))}
    </div>
  )
}
