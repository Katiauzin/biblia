'use client'
import { enviarTexto } from '@/dados/compartilhar'
import { naGrade } from '@/nucleo/jogos'
import { PONTOS, TENTATIVAS, textoDoResultado } from '@/nucleo/palavra'
import { normalizar, pesosDasPalavras } from '@/nucleo/texto'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Campo } from '../jogo/Campo'
import { Resultado } from '../jogo/Resultado'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import { useTextos } from '../jogo/useTextos'
import css from './Fim.module.css'
import { Tentativas } from './Retalhos'

const comMaiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1)

/** O versículo com a palavra em retalho. */
function Verso({ texto, palavra }: { texto: string; palavra: string }) {
  return texto.split(/(\p{L}+)/u).map((x, i) => (i % 2 && normalizar(x) === normalizar(palavra) ? <mark key={i}>{x}</mark> : x))
}

export interface Final {
  palavra: string
  ref: string
  modo: 'dia' | 'treino'
  pontos: number
  /** Falta quando a partida foi feita em outro aparelho e veio no backup. */
  tentativas?: string[]
  guardou: boolean
  /** O dia da palavra, por extenso. Nulo quando já é outro dia. */
  hoje: boolean
  dia: string
}

export function Fim({ f, novo }: { f: Final; novo: { nome: string; aoTocar: () => void } }) {
  const endereco = useEnderecoDoTrecho()
  const { textos, erro } = useTextos([f.ref])
  const texto = textos?.get(f.ref)
  const doDia = f.modo === 'dia'
  const em = f.tentativas?.length ?? PONTOS.indexOf(f.pontos as (typeof PONTOS)[number]) + 1

  async function compartilhar() {
    const foi = await enviarTexto(textoDoResultado({ dia: f.dia, tentativas: f.tentativas!, palavra: naGrade(f.palavra), endereco: `${location.origin}/palavra-do-dia` }))
    if (foi === 'copiado') avisar('Resultado copiado. É só colar na conversa.')
    if (foi === 'falhou') avisar('Este aparelho não deixou compartilhar.')
  }

  return (
    <Campo cor="jenipapo">
      <Resultado titulo={comMaiuscula(f.palavra)} pesos={pesosDasPalavras(texto ?? f.ref)} novo={novo} guardou={f.guardou}>
        <p>
          {f.pontos > 0
            ? `Você descobriu ${doDia ? 'a palavra do dia ' : ''}em ${em} de ${TENTATIVAS} tentativas e ganhou ${f.pontos} pontos.`
            : `Esta era a palavra${doDia ? (f.hoje ? ' de hoje' : ' do dia') : ''}. Veja onde ela aparece na Bíblia.`}
        </p>
        <figure className={css.verso}>
          {texto ? (
            <blockquote>
              <Verso texto={texto} palavra={f.palavra} />
            </blockquote>
          ) : (
            <p className={css.espera}>{erro ? 'O versículo aparece aqui quando a internet voltar.' : 'Abrindo o versículo...'}</p>
          )}
          <figcaption>
            <span>{nomeTrecho(lerTrecho(f.ref)!)}</span>
            <Botao variante="ler" href={endereco(f.ref)}>
              Ler na Bíblia
            </Botao>
          </figcaption>
        </figure>
        {doDia && (
          <div className={css.partida}>
            {f.tentativas && (
              <>
                <Tentativas tentativas={f.tentativas} palavra={f.palavra} mini />
                <Botao variante="contorno" icone="envia" onClick={() => void compartilhar()}>
                  Compartilhar resultado
                </Botao>
              </>
            )}
            <p>{f.hoje ? 'Amanhã tem outra palavra.' : 'Já tem palavra nova para hoje.'}</p>
          </div>
        )}
      </Resultado>
    </Campo>
  )
}
