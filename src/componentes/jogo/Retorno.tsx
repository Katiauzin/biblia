'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, type ReactNode } from 'react'
import { origemDaRota } from '@/nucleo/origens'
import { enderecoLeitura } from '@/nucleo/referencia'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Fio } from './Fio'
import css from './Retorno.module.css'

/** Endereço da leitura no trecho, já com o caminho de volta para o jogo desta tela. */
export function useEnderecoDoTrecho() {
  const de = origemDaRota(usePathname())
  return (ref: string) => enderecoLeitura({ ...lerTrecho(ref)!, de })
}

/**
 * O que vem depois da resposta: a explicação, "Ler na Bíblia" e a ação de seguir.
 * O foco vai para cá, para quem usa teclado ou leitor de tela ouvir a explicação e seguir com Enter.
 * `ver` é um botão antes do de seguir, para quem mostra o versículo ali mesmo. `depois` fica entre o texto e os botões.
 */
export function Retorno({ children, referencia, acertou, seguir, ver, depois }: { children: ReactNode; referencia?: string; acertou?: boolean; seguir?: { nome: string; aoTocar: () => void }; ver?: ReactNode; depois?: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null)
  const endereco = useEnderecoDoTrecho()
  useEffect(() => caixa.current?.focus({ preventScroll: true }), [])
  const t = referencia ? lerTrecho(referencia) : null
  return (
    <div ref={caixa} className={css.retorno} tabIndex={-1} role="group" aria-label="Resposta">
      {acertou && <Fio noTopo />}
      <div className={css.miolo}>
        <div className={css.texto} role="status">
          {children} {t && <strong>{nomeTrecho(t)}</strong>}
        </div>
        {depois}
        <div className={css.acoes}>
          {ver}
          {t && (
            <Botao variante="ler" href={endereco(referencia!)}>
              Ler na Bíblia
            </Botao>
          )}
          {seguir && <Botao onClick={seguir.aoTocar}>{seguir.nome}</Botao>}
        </div>
      </div>
    </div>
  )
}
