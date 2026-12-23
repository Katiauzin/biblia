'use client'
import type { CSSProperties, ReactNode, Ref } from 'react'
import { daParte, PASSOS_DE_COR, situacao, type Parte } from '@/nucleo/decor'
import { infoVersao, type IdVersao } from '@/nucleo/versoes'
import { Botao } from '../Botao'
import { Painel } from '../ordem/Painel'
import css from './decor.module.css'
import { Moldura, tamanho } from './Moldura'
import { Ouvir } from './Ouvir'

interface Props {
  barra: ReactNode
  h1: Ref<HTMLHeadingElement>
  referencia: string
  versao: IdVersao
  /** A versão em que a pessoa lê, quando ela treina este versículo em outra. */
  outra?: IdVersao
  aoTrocar: (v: IdVersao) => void
  texto: string
  /** Só em um versículo comprido. */
  partes: readonly Parte[]
  parte?: Parte
  /** O último passo feito em cada parte. */
  feitos: readonly number[]
  aoEscolher: (p: Parte) => void
  /** Já há este treino em outra versão, e ele dá lugar a este. */
  troca: boolean
  feito: number
  comecar: (passo: number) => void
}

/** O versículo inteiro, para ler uma vez. Se for comprido, a pessoa escolhe a parte que quer guardar. */
export function Abertura({ barra, h1, referencia, versao, outra, aoTrocar, texto, partes, parte, feitos, aoEscolher, troca, feito, comecar }: Props) {
  const daVez = daParte(texto, parte)
  return (
    <Moldura
      {...{ barra, h1, feito }}
      texto={daVez}
      titulo={referencia}
      ajuda={partes.length ? 'Ele é comprido. Escolha a parte que você quer guardar e leia uma vez, em voz alta se puder.' : 'Leia uma vez, em voz alta se puder.'}
      embaixo={
        <Painel
          acoes={
            <>
              {feito > 0 && (
                <Botao variante="contorno" onClick={() => comecar(0)}>
                  Do começo
                </Botao>
              )}
              <Botao onClick={() => comecar(feito === 4 ? 3 : feito)}>{feito === 4 ? 'Dizer de cor' : feito ? 'Continuar' : 'Começar'}</Botao>
            </>
          }
        >
          {feito === 4
            ? `${partes.length ? 'Esta parte' : 'Este'} você já guardou. Dá para treinar sempre que quiser.`
            : feito
              ? `Você já fez ${feito} dos ${PASSOS_DE_COR.length} passos. Dá para continuar de onde parou.`
              : troca
                ? 'Você já treinou este versículo em outra versão. Quando você terminar o primeiro passo, este treino entra no lugar daquele.'
                : 'São quatro passos curtos, cada um com menos ajuda. Dá para parar em qualquer um.'}
        </Painel>
      }
    >
      {partes.length ? (
        <fieldset className={css.partes}>
          <legend className="so">Partes do versículo</legend>
          {partes.map((p, i) => (
            <label key={p.de}>
              <input type="radio" name="parte" checked={p.de === parte?.de && p.ate === parte.ate} onChange={() => aoEscolher(p)} />
              <span>
                {daParte(texto, p)}
                {feitos[i] > 0 && <small>{situacao(feitos[i])}</small>}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <blockquote className={css.verso} style={{ '--tam': tamanho(texto) } as CSSProperties}>
          {texto}
        </blockquote>
      )}
      <div className={css.linha}>
        <Ouvir texto={daVez} />
        <span>{infoVersao(versao).curto}</span>
      </div>
      {outra && (
        <p className={css.outra}>
          Você treina este na {infoVersao(versao).curto}.{' '}
          <button type="button" onClick={() => aoTrocar(outra)}>
            Treinar na {infoVersao(outra).curto}
          </button>
        </p>
      )}
    </Moldura>
  )
}
