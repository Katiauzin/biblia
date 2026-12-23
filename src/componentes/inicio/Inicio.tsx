'use client'
import { porExtenso, saudacao } from '@/nucleo/calendario'
import { ConviteInstalar } from '../ConviteInstalar'
import { Marca } from '../Marca'
import { Semana } from '../progresso/Semana'
import { Atalhos } from './Atalhos'
import css from './Inicio.module.css'
import { LembrarDaCopia } from './LembrarDaCopia'
import { LivrosNoAparelho } from './LivrosNoAparelho'
import { ParaHoje } from './ParaHoje'
import { PorOndeComecar } from './PorOndeComecar'
import { useNova } from './retomar'
import { useAgora } from './useAgora'
import { VersiculoDoDia } from './VersiculoDoDia'

/** O versículo, um bloco só para o dia e, embaixo, o que faz falta de vez em quando. */
export function Inicio() {
  const agora = useAgora()
  const nova = useNova()
  return (
    <div className={css.inicio}>
      <header className={css.topo}>
        <h1 className="so">Início</h1>
        <Marca tamanho={40} />
        <p>
          <b>{agora && (nova ? 'Grão a Grão' : saudacao(agora))}</b>
          <span>{agora && (nova ? 'A Bíblia, lições e jogos, um pouco por dia' : porExtenso(agora))}</span>
        </p>
      </header>
      <div className={css.dia}>
        <VersiculoDoDia hoje={agora} />
      </div>
      <div className={css.resto}>
        {nova ? <PorOndeComecar /> : <ParaHoje hoje={nova === undefined ? null : agora} />}
        {!nova && <Semana hoje={agora} />}
        <Atalhos hoje={agora} nova={nova ?? true} />
        <ConviteInstalar />
        <LivrosNoAparelho />
        <LembrarDaCopia />
      </div>
    </div>
  )
}
