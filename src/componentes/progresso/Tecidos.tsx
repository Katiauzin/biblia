import { useRef, useState } from 'react'
import { mudarAjustes, useAjustes } from '@/dados/ajustes'
import { ETAPAS, NIVEIS_COM_NOME, PANO_INICIAL, panosDe, type NivelComNome } from '@/nucleo/niveis'
import { Botao } from '../Botao'
import { Folha } from '../Folha'
import { Icone } from '../Icone'
import { useSecao } from '../useSecao'
import { PanoDoNivel } from './PanoDoNivel'
import css from './Tecidos.module.css'

const PROXIMOS = 2
/** Os últimos ganhos que cabem na tela Você. Com os próximos, duas fileiras no celular. */
const ULTIMOS = 6

/** Os tecidos que os níveis liberam. A pessoa escolhe um dos seus, e os próximos aparecem como convite, com o nível em que vêm. */
export function Tecidos({ pontos }: { pontos: number }) {
  const tem = panosDe(pontos)
  const { pano } = useAjustes()
  const escolhido = tem.includes(pano) ? pano : PANO_INICIAL
  const [todos, setTodos] = useState(false)
  const secao = useRef<HTMLElement>(null)
  // Quem vem do aviso de nível novo chega direto aqui. A seção só existe depois de ler o aparelho.
  useSecao('tecidos', secao)

  const cada = (x: NivelComNome) => <Tecido key={x.pano} x={x} tem={tem.includes(x.pano)} escolhido={x.pano === escolhido} />
  const ultimos = NIVEIS_COM_NOME.slice(Math.max(0, tem.length - ULTIMOS), tem.length)
  // O escolhido fica sempre à vista, mesmo que seja dos primeiros.
  const seus = ultimos.some((x) => x.pano === escolhido) ? ultimos : [NIVEIS_COM_NOME.find((x) => x.pano === escolhido)!, ...ultimos.slice(1)]
  return (
    <section ref={secao} id="tecidos" className={css.tecidos} aria-labelledby="titulo-tecidos">
      <div className={css.topo}>
        <h2 id="titulo-tecidos">Seus tecidos</h2>
        <span>
          {tem.length} de {NIVEIS_COM_NOME.length}
        </span>
      </div>
      <p>Cada nível traz um. O que você escolher aparece ao lado do seu nome quando jogar com amigos.</p>
      <ul className={css.grade}>
        {seus.map(cada)}
        {NIVEIS_COM_NOME.slice(tem.length, tem.length + PROXIMOS).map(cada)}
      </ul>
      <Botao variante="contorno" cheio onClick={() => setTodos(true)}>
        Ver os {NIVEIS_COM_NOME.length} tecidos
      </Botao>
      {todos && (
        <Folha titulo="Os tecidos de cada nível" aoFechar={() => setTodos(false)}>
          {ETAPAS.map((etapa) => (
            <section key={etapa} className={css.etapa}>
              <h3>{etapa}</h3>
              <ul className={css.grade}>{NIVEIS_COM_NOME.filter((x) => x.etapa === etapa).map(cada)}</ul>
            </section>
          ))}
        </Folha>
      )}
    </section>
  )
}

function Tecido({ x: { n, nome, pano }, tem, escolhido }: { x: NivelComNome; tem: boolean; escolhido: boolean }) {
  if (!tem)
    return (
      <li className={css.falta}>
        <PanoDoNivel id={pano} parte={0} />
        <b>{nome}</b>
        <span>no nível {n}</span>
      </li>
    )
  return (
    <li>
      <button type="button" aria-pressed={escolhido} onClick={() => mudarAjustes({ pano })}>
        <PanoDoNivel id={pano} />
        <b>{nome}</b>
        {escolhido && (
          <span className={css.marca}>
            <Icone nome="certo" tamanho={16} traco={3.4} />
            em uso
          </span>
        )}
      </button>
    </li>
  )
}
