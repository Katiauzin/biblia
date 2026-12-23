'use client'
import { useState } from 'react'
import { configurar } from '@/dados/sala'
import { NIVEIS, NOME_DO_NIVEL } from '@/nucleo/perguntas'
import { QUANTAS, SEGUNDOS, TIPOS, type Config } from '@/nucleo/sala'
import { Botao } from '../Botao'
import { Escolha } from '../Controles'
import { Folha } from '../Folha'
import css from './Ajustes.module.css'
import { comoVaiSer, nomeDoTipo } from './frases'

/** O que vai ser jogado. Todos veem; só quem cuida da sala muda. */
export function Ajustes({ config, podeMudar }: { config: Config; podeMudar: boolean }) {
  const [aberto, setAberto] = useState(false)
  const mudar = (parte: Partial<Config>) => configurar({ ...config, ...parte })
  return (
    <>
      <div className={css.linha}>
        <p>
          <b>{nomeDoTipo(config.tipo)}</b>
          {comoVaiSer(config)}
        </p>
        {podeMudar && (
          <Botao variante="contorno" className={css.mudar} onClick={() => setAberto(true)}>
            Mudar
          </Botao>
        )}
      </div>
      {aberto && podeMudar && (
        <Folha titulo="Como vai ser a partida" aoFechar={() => setAberto(false)}>
          <div className={css.escolhas}>
            <div className={css.jogos}>
              <Escolha titulo="O que jogar" opcoes={[{ valor: '', nome: 'Mistura' }, ...TIPOS.map((t) => ({ valor: t, nome: nomeDoTipo(t) }))]} valor={config.tipo ?? ''} aoMudar={(t) => mudar({ tipo: TIPOS.find((x) => x === t) })} />
            </div>
            {config.tipo !== 'quem' && <Escolha titulo="Nível" opcoes={[{ valor: '', nome: 'Todos' }, ...NIVEIS.map((n) => ({ valor: n, nome: NOME_DO_NIVEL[n] }))]} valor={config.nivel ?? ''} aoMudar={(n) => mudar({ nivel: NIVEIS.find((x) => x === n) })} />}
            <Escolha titulo="Quantas perguntas" opcoes={QUANTAS.map((n) => ({ valor: n, nome: String(n) }))} valor={config.quantas} aoMudar={(quantas) => mudar({ quantas })} />
            <Escolha titulo="Tempo para cada uma" opcoes={SEGUNDOS.map((n) => ({ valor: n, nome: `${n} s` }))} valor={config.segundos} aoMudar={(segundos) => mudar({ segundos })} />
          </div>
          <Botao cheio className={css.pronto} onClick={() => setAberto(false)}>
            Pronto
          </Botao>
        </Folha>
      )}
    </>
  )
}
