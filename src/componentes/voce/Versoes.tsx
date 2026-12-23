'use client'
import { useEffect, useState } from 'react'
import { lerAjustes, useAjustes } from '@/dados/ajustes'
import { carregarLivro } from '@/dados/biblia'
import { apagarDoAparelho, iniciarDownload, pararDownload, trocarVersao, useSemInternet, verNoAparelho } from '@/dados/semInternet'
import { BASE, EXTRAS, infoVersao, tamanhoDa, type IdExtra } from '@/nucleo/versoes'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Etiqueta } from '../versoes/Etiqueta'
import { TrocarVersao } from '../versoes/TrocarVersao'
import css from './Versoes.module.css'
import geral from './voce.module.css'

/** A versão em que a pessoa lê, e as que ela pode deixar no aparelho. */
export function Versoes() {
  const { versao } = useAjustes()
  const [trocando, setTrocando] = useState(false)
  return (
    <section className={geral.bloco} aria-labelledby="versoes">
      <h2 id="versoes">Versões da Bíblia</h2>
      <div className={css.emUso}>
        <p>
          Você lê na <b>{infoVersao(versao).curto}</b>.
        </p>
        <Botao variante="contorno" className={css.botao} aria-haspopup="dialog" onClick={() => setTrocando(true)}>
          Trocar
        </Botao>
      </div>
      <h3>Para ler sem internet</h3>
      <ul>
        {EXTRAS.map((v) => (
          <Extra key={v.id} id={v.id} nome={v.curto} />
        ))}
      </ul>
      {trocando && <TrocarVersao abrir={(v) => carregarLivro('GEN', v)} aoFechar={() => setTrocando(false)} />}
    </section>
  )
}

/** Uma versão que só vem para o aparelho quando a pessoa pede ou escolhe para ler. */
function Extra({ id, nome }: { id: IdExtra; nome: string }) {
  const { estado, livros, total } = useSemInternet(id)
  useEffect(() => void verNoAparelho(id), [id])
  const baixando = estado === 'baixando'
  const pronta = estado === 'pronto'
  const apagar = async () => {
    const lia = lerAjustes().versao === id
    if (!(await apagarDoAparelho(id))) return avisar('Não deu para apagar. Tente de novo.')
    avisar(`A ${nome} saiu do aparelho.${lia ? ` Agora você lê a ${infoVersao(BASE).curto}.` : ''}`, {
      rotulo: 'Desfazer',
      fazer: () => {
        void iniciarDownload(true, id)
        if (lia) trocarVersao(id)
      },
    })
  }
  return (
    <li className={css.extra}>
      <Etiqueta versao={id} />
      <p>
        <b>{nome}</b>
        <span role="status">
          {pronta
            ? `No aparelho, ${tamanhoDa(id)}`
            : estado === 'sem-espaco'
              ? 'Faltou espaço no aparelho'
              : baixando
                ? `${livros} de ${total} livros`
                : livros
                  ? `${livros} de ${total} livros. São ${tamanhoDa(id)} ao todo`
                  : estado === 'sem-internet'
                    ? 'A internet não respondeu'
                    : tamanhoDa(id)}
        </span>
      </p>
      <div className={css.botoes}>
        {livros > 0 && !baixando && (
          <Botao variante={pronta ? 'suave' : 'texto'} className={css.botao} onClick={() => void apagar()}>
            Apagar <span className="so">a {nome}</span>
          </Botao>
        )}
        {!pronta && (
          <Botao variante="suave" className={css.botao} disabled={estado === 'verificando'} onClick={() => (baixando ? pararDownload(id) : void iniciarDownload(true, id))}>
            {baixando ? 'Parar' : 'Baixar'} <span className="so">a {nome}</span>
          </Botao>
        )}
      </div>
    </li>
  )
}
