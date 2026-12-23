import { useState } from 'react'
import { lerGuardado } from '@/dados/backup'
import { reabrir } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { Botao } from '../Botao'
import css from './voce.module.css'

/** Tudo o que a pessoa guardou. Sem valor enquanto lê. Nulo se o aparelho não deixou ler, e aí `tentar` lê de novo. */
export function useGuardado() {
  const [vez, setVez] = useState(0)
  const dados = useConsulta(() => lerGuardado().catch(() => null), [vez], null)
  return {
    dados,
    tentar: () => {
      reabrir()
      setVez(vez + 1)
    },
  }
}

export const NaoDeuParaLer = ({ aoTentar }: { aoTentar: () => void }) => (
  <section className={css.bloco} role="alert">
    <h2>Não deu para ler o que está guardado</h2>
    <p className={css.apoio}>O navegador não abriu os dados deste aparelho. Se a aba for privada, abra o app em uma aba comum.</p>
    <Botao variante="contorno" onClick={aoTentar}>
      Tentar de novo
    </Botao>
  </section>
)
