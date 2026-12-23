'use client'
import type { ReactNode } from 'react'
import { useAjustes } from '@/dados/ajustes'
import { fioDe } from '@/dados/fioDoDia'
import { trocarVersao } from '@/dados/semInternet'
import { infoLivro } from '@/nucleo/livros'
import { lerCodigo } from '@/nucleo/referencia'
import { acharVerso } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { BASE, infoVersao } from '@/nucleo/versoes'
import { Botao } from '../Botao'
import { useCapitulo } from '../inicio/useCapitulo'
import { Cortina } from '../jogo/Cortina'
import { Navegacao } from '../Navegacao'
import { useUmToqueSo } from '../ordem/gestos'
import { useTitulo } from '../ordem/useTitulo'
import { Fim } from './Fim'
import css from './Fio.module.css'
import { Ler } from './Ler'
import { Orar } from './Orar'
import { Pensar } from './Pensar'
import { dataDo } from './regras'
import { Topo } from './Topo'
import { useAndar } from './useAndar'

/** Ler, pensar e orar a partir do versículo do dia. Um passo por vez, e dá para sair e voltar em qualquer um. */
export function FioDoDia() {
  const { fio, guardou, ir, escolher } = useAndar()
  const { versao } = useAjustes()
  const hoje = fio && fioDe(dataDo(fio.dia))
  const ref = hoje && lerCodigo(hoje.ref)
  const { cap, erro, tentar } = useCapitulo(ref?.l, ref?.c, versao)
  const verso = ref && cap && acharVerso(cap, ref.v)
  const h1 = useTitulo()
  useUmToqueSo(500)

  if (erro && ref)
    return (
      <Moldura>
        <Topo passo={fio.passo} aoVoltar={ir} />
        <div className={css.recado}>
          <h1 ref={h1} tabIndex={-1}>
            O texto de hoje ainda não chegou
          </h1>
          <p role="alert">
            {infoLivro(ref.l)!.nome} ainda não está neste aparelho{versao !== BASE && `, na ${infoVersao(versao).curto}`}, e a internet não respondeu.
          </p>
          <Botao cheio onClick={tentar}>
            Tentar de novo
          </Botao>
          {versao !== BASE && (
            <Botao variante="contorno" cheio onClick={() => trocarVersao(BASE)}>
              Ler na {infoVersao(BASE).curto}
            </Botao>
          )}
        </div>
      </Moldura>
    )
  if (!hoje || !verso)
    return (
      <Moldura>
        <Topo passo={fio?.passo} />
        <p className={css.espera} role="status">
          Abrindo {hoje ? nomeTrecho(lerTrecho(hoje.trecho)!) : 'o versículo de hoje'}
        </p>
      </Moldura>
    )

  // As palavras são contadas no texto de uma versão. Em outra, a conta cairia em outras palavras.
  const vale = fio.de !== undefined && fio.versao === versao
  const parte = vale ? { de: fio.de!, ate: fio.ate! } : undefined
  const seguir = (passo: 'pensar' | 'orar' | 'pronto') => () => ir(passo, vale ? {} : { de: undefined, ate: undefined, versao: undefined })
  const doDia = { hoje, cap, verso, versao, parte, h1 }
  const topo = (lado?: ReactNode) => (
    <Topo passo={fio.passo} aoVoltar={ir}>
      {lado}
    </Topo>
  )
  return (
    <Moldura escuro={fio.passo === 'orar' || fio.passo === 'pronto'}>
      {fio.passo === 'ler' && <Ler {...doDia} topo={topo} seguir={seguir('pensar')} />}
      {fio.passo === 'pensar' && <Pensar {...doDia} topo={topo} escolher={(p) => escolher(p && { ...p, versao })} seguir={seguir('orar')} />}
      {fio.passo === 'orar' && <Orar {...doDia} topo={topo} seguir={seguir('pronto')} />}
      {fio.passo === 'pronto' && <Fim {...doDia} topo={topo} guardou={guardou} />}
    </Moldura>
  )
}

function Moldura({ escuro = false, children }: { escuro?: boolean; children: ReactNode }) {
  return (
    <>
      <main className={css.fio} data-escuro={escuro}>
        <div className={css.miolo}>{children}</div>
      </main>
      <Cortina />
      <div data-menu="largo">
        <Navegacao />
      </div>
    </>
  )
}
