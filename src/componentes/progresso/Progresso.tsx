'use client'
import type { CSSProperties } from 'react'
import { feitosDe } from '@/dados/progresso'
import { diaCorrido } from '@/nucleo/calendario'
import type { DiaAtivo, Guardado, Resposta } from '@/nucleo/guardados'
import { NOME_DO_TEMA, type Tema } from '@/nucleo/perguntas'
import { porTema } from '@/nucleo/progresso'
import { PAUSA, sequencia } from '@/nucleo/sequencia'
import { useAgora } from '../inicio/useAgora'
import { Medalhas } from './Medalhas'
import css from './Progresso.module.css'

/** Dias, acertos por tema e medalhas, na tela Você. Cada parte só aparece quando tem o que mostrar. */
export function Progresso({ dados }: { dados: Guardado | null | undefined }) {
  const agora = useAgora()
  if (!dados || !agora) return null
  const hoje = diaCorrido(agora)
  return (
    <>
      {dados.dias.length > 0 && <Dias dias={dados.dias} hoje={hoje} />}
      {dados.respostas.length > 0 && <Temas respostas={dados.respostas} />}
      <Medalhas feitos={feitosDe(dados, hoje)} />
    </>
  )
}

const emDias = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'dia' : 'dias'}`
const FAIXA = 30
const CORES = ['var(--f-verde)', 'var(--acafrao)', 'var(--f-verde)', 'var(--urucum)', 'var(--acafrao)']

function Dias({ dias, hoje }: { dias: DiaAtivo[]; hoje: number }) {
  const ativos = new Set(dias.map((d) => d.dia))
  const s = sequencia(ativos, hoje)
  const ultimos = Array.from({ length: FAIXA }, (_, i) => hoje - FAIXA + 1 + i)
  return (
    <section className={`${css.bloco} ${css.dias}`} aria-labelledby="dias">
      <h2 id="dias">{emDias(s.total)} com leitura, lição ou jogo</h2>
      <div className={css.trinta} aria-hidden="true">
        {ultimos.map((d, i) => (
          <i key={d} data-foi={ativos.has(d)} style={{ '--k': CORES[d % CORES.length], '--i': i } as CSSProperties} />
        ))}
      </div>
      <p className={css.pontas} aria-hidden="true">
        <span>Últimos {FAIXA} dias</span>
        <span>Hoje</span>
      </p>
      <p className="so">
        {ultimos.filter((d) => ativos.has(d)).length} nos últimos {FAIXA} dias.
      </p>
      {s.maior > 1 && (
        <dl>
          {s.atual > 0 && (
            <div>
              <dt>Sequência de agora</dt>
              <dd>{emDias(s.atual)}</dd>
            </div>
          )}
          <div>
            <dt>Maior sequência</dt>
            <dd>{emDias(s.maior)}</dd>
          </div>
        </dl>
      )}
      <p className="sub">Uma pausa de até {PAUSA} dias não interrompe a sequência.</p>
    </section>
  )
}

/** Com menos respostas que isto, uma porcentagem diria mais do que se sabe. */
const POUCAS = 10
const COR_DO_TEMA: Record<Tema, string> = {
  personagens: 'var(--f-rosa)',
  milagres: 'var(--f-laranja)',
  parabolas: 'var(--f-verde)',
  reis: 'var(--f-amarelo)',
  profetas: 'var(--f-rosa)',
  'vida-de-jesus': 'var(--f-azul)',
  cartas: 'var(--f-verde)',
}

function Temas({ respostas }: { respostas: Resposta[] }) {
  return (
    <section className={css.bloco} aria-labelledby="temas">
      <h2 id="temas">Acertos por tema</h2>
      <ul className={css.temas}>
        {porTema(respostas).map(({ tema, certas, total }) => (
          <li key={tema} style={{ '--k': COR_DO_TEMA[tema] } as CSSProperties}>
            <b>{NOME_DO_TEMA[tema]}</b>
            <span className="sub">
              {certas.toLocaleString('pt-BR')} de {total.toLocaleString('pt-BR')}
            </span>
            {total >= POUCAS && <strong>{Math.round((certas / total) * 100)}%</strong>}
            <div className={css.barra} aria-hidden="true">
              {/* Com poucas respostas, um ponto para cada uma, sem encher a linha. */}
              {total >= POUCAS ? <i style={{ width: `${(certas / total) * 100}%` }} /> : Array.from({ length: total }, (_, i) => <i key={i} className={css.ponto} data-certa={i < certas} />)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
