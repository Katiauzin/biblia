import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useAjustes } from '@/dados/ajustes'
import type { MotivoVoz } from '@/dados/voz'
import { enderecoLeitura, lerCodigo } from '@/nucleo/referencia'
import { textoDe } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho, versosDoTrecho } from '@/nucleo/trecho'
import { infoVersao } from '@/nucleo/versoes'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { SemVoz } from '../leitura/Ouvir'
import { mostrarVerso } from '../leitura/rolagem'
import { useVoz } from '../leitura/useVoz'
import { Passagem } from '../trilha/Passagem'
import css from './Fio.module.css'
import type { DoPasso } from './passo'

/** A passagem inteira, com o versículo do dia em destaque. */
export function Ler({ hoje, cap, versao, h1, topo, seguir }: DoPasso & { seguir: () => void }) {
  const { voz: ritmo } = useAjustes()
  const [semVoz, setSemVoz] = useState<MotivoVoz | null>(null)
  const { fala, voz } = useVoz(ritmo, setSemVoz)
  const trecho = lerTrecho(hoje.trecho)!
  const ouvindo = fala.estado !== 'parada'

  const tocar = () => {
    if (fala.estado === 'falando') return voz.current?.pausar()
    if (fala.estado === 'pausada') return voz.current?.continuar()
    setSemVoz(null)
    const falas = versosDoTrecho(cap, trecho).map((x) => ({ v: x.v, texto: textoDe(x) }))
    void voz.current?.tocar(falas, falas[0].v, ritmo)
  }

  // A tela acompanha a voz, sem puxar de volta quem acabou de rolar.
  const mexeu = useRef(0)
  useEffect(() => {
    const rolou = () => void (mexeu.current = Date.now())
    const gestos = ['wheel', 'touchmove'] as const
    gestos.forEach((g) => addEventListener(g, rolou, { passive: true }))
    return () => gestos.forEach((g) => removeEventListener(g, rolou))
  }, [])
  useEffect(() => {
    if (fala.v !== null && Date.now() - mexeu.current > 4000) mostrarVerso(fala.v)
  }, [fala.v])

  return (
    <>
      {topo(
        <button type="button" aria-label={fala.estado === 'falando' ? 'Pausar' : fala.estado === 'pausada' ? 'Ouvir, continuar' : 'Ouvir'} aria-busy={fala.estado === 'preparando'} onClick={tocar}>
          <Icone nome={fala.estado === 'falando' ? 'pausa' : 'som'} tamanho={24} />
          {fala.estado === 'falando' ? 'Pausar' : 'Ouvir'}
        </button>,
      )}
      <div className={css.ler}>
        <h1 ref={h1} tabIndex={-1}>
          {nomeTrecho(trecho)}
        </h1>
        {hoje.quem && <p className={css.quem}>{hoje.quem}</p>}
        <Passagem cap={cap} trecho={hoje.trecho} realce={[ouvindo && fala.v !== null ? `${trecho.l}.${trecho.c}.${fala.v}` : hoje.ref]} />
        <p className={css.depois}>
          <Link href={enderecoLeitura({ ...lerCodigo(hoje.ref)!, de: 'fio' })}>Abrir o capítulo</Link>
          <span className="sub">Texto da {infoVersao(versao).nome}.</span>
        </p>
      </div>
      <Base>
        <Botao cheio onClick={seguir}>
          Continuar
        </Botao>
      </Base>
      {semVoz && <SemVoz motivo={semVoz} aoTentar={tocar} aoFechar={() => setSemVoz(null)} />}
    </>
  )
}

/** O botão do passo, no mesmo lugar em todos. */
export const Base = ({ children }: { children: React.ReactNode }) => (
  <div className={css.base} data-cobre>
    {children}
  </div>
)
