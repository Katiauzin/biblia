import { useState } from 'react'
import { banco, insistir } from '@/dados/banco'
import { useConsulta } from '@/dados/consulta'
import { parteEscolhida } from '@/nucleo/fio'
import { textoDe } from '@/nucleo/texto'
import { codigoTrecho, lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Botao } from '../Botao'
import { Anotacao } from '../leitura/Anotacao'
import css from './Fio.module.css'
import { Base } from './Ler'
import { Palavras } from './Palavras'
import { tamanho, type DoPasso } from './passo'
import { fraseDe, type Escolha, type Parte } from './regras'

/** Escolher uma parte do versículo e olhar para ela com uma pergunta. Nada disto é preciso para seguir. */
export function Pensar({ hoje, verso, parte, h1, topo, escolher, seguir }: DoPasso & { escolher: (p: Parte | undefined) => void; seguir: () => void }) {
  const texto = textoDe(verso)
  /** Só enquanto falta a segunda ponta. Ela existe só nesta tela: o que se guarda já é a frase inteira, para quem parar no primeiro toque. */
  const [ponta, setPonta] = useState<Escolha>()
  const escolha: Escolha | undefined = parte && (ponta ?? parte)
  const aberta = escolha?.aberta
  const mudar = (e: Escolha | undefined) => {
    setPonta(e?.aberta ? e : undefined)
    escolher(e?.aberta ? fraseDe(texto, e.de) : e)
  }
  const recomecar = () => {
    mudar(undefined)
    // O botão some. O foco vai para o pedido, e o Tab seguinte cai nas partes.
    document.getElementById('escolher')!.focus({ preventScroll: true })
  }

  const trecho = lerTrecho(hoje.trecho)!
  const cod = codigoTrecho(trecho)
  const nota = useConsulta(async () => (await insistir(() => banco.notas.get(cod)).catch(() => undefined)) ?? null, [cod], null)
  const [escrevendo, setEscrevendo] = useState(false)

  return (
    <>
      {topo()}
      <div className={css.pensar}>
        <section className={css.verso} aria-labelledby="escolher">
          <h1 id="escolher" ref={h1} tabIndex={-1}>
            Toque onde começa e onde termina a parte que chamou sua atenção.
          </h1>
          <Palavras texto={texto} tamanho={tamanho(texto)} escolha={escolha} aoEscolher={mudar} />
          <p className={css.ref}>
            <b>{nomeTrecho(lerTrecho(hoje.ref)!)}</b>
            {aberta ? (
              <span>Agora, onde termina?</span>
            ) : (
              escolha && (
                <button type="button" onClick={recomecar}>
                  Escolher de novo
                </button>
              )
            )}
          </p>
          <p className="so" role="status">
            {escolha && !aberta && `Parte escolhida: ${parteEscolhida(texto, escolha)}`}
          </p>
        </section>
        <section className={css.pergunta} aria-labelledby="pergunta">
          <h2 id="pergunta">{hoje.pergunta}</h2>
          {nota && <p className={css.escrito}>{nota.texto}</p>}
          <Botao variante="contorno" icone="nota" disabled={nota === undefined} onClick={() => setEscrevendo(true)}>
            {nota ? 'Mudar o que escrevi' : 'Escrever'}
          </Botao>
          {!nota && <p className="sub">Só se quiser. Fica nas suas anotações.</p>}
        </section>
      </div>
      <Base>
        <Botao cheio onClick={seguir}>
          Continuar
        </Botao>
      </Base>
      {escrevendo && <Anotacao trecho={trecho} atual={nota ?? undefined} pergunta={hoje.pergunta} aoFechar={() => setEscrevendo(false)} />}
    </>
  )
}
