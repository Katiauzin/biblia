'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { anotarAntes, telaDeAntes } from '@/dados/caminho'
import { citar } from '@/nucleo/citacao'
import { infoLivro } from '@/nucleo/livros'
import { lerOrigem } from '@/nucleo/origens'
import { enderecoLeitura } from '@/nucleo/referencia'
import { lerTrecho, nomeTrecho, textoDoTrecho, trechoDe, versosDoTrecho } from '@/nucleo/trecho'
import { IDS_VERSOES, infoVersao } from '@/nucleo/versoes'
import { BotaoIcone } from '../Botao'
import { useCapitulo } from '../inicio/useCapitulo'
import { Problema } from '../leitura/Estados'
import css from './Compartilhar.module.css'
import { Imagem } from './Imagem'

/** /compartilhar?ref=JHN.3.16-17&versao=onbv. Sem versão, é a Bíblia Livre, como no versículo do dia. */
export function Compartilhar() {
  const router = useRouter()
  const q = useSearchParams()
  const pedido = lerTrecho(q.get('ref')?.toUpperCase() ?? '')
  const versao = IDS_VERSOES.find((id) => id === q.get('versao')) ?? 'blivre'
  const { cap, erro, tentar } = useCapitulo(pedido?.l, pedido?.c, versao)
  const versos = cap && pedido ? versosDoTrecho(cap, pedido) : []
  useEffect(anotarAntes, [])

  if (!pedido || !pedido.vs.length)
    return (
      <Problema
        l={pedido?.l}
        titulo="Qual versículo você quer compartilhar?"
        texto={
          pedido
            ? 'Um capítulo inteiro não cabe em uma imagem. Na Bíblia, toque nos versículos que você quer e depois em Compartilhar.'
            : 'O endereço não diz um versículo que exista nesta edição. Na Bíblia, toque nos versículos que você quer e depois em Compartilhar.'
        }
        acao="Escolher na Bíblia"
      />
    )
  if (erro)
    return (
      <Problema
        l={pedido.l}
        titulo={`Não deu para abrir ${infoLivro(pedido.l)!.nome}`}
        texto="Este livro ainda não está no aparelho e a internet não respondeu. Quando ela voltar, a imagem aparece aqui."
        acao="Escolher outro livro"
        aoTentar={tentar}
      />
    )

  /** De volta ao que a pessoa estava lendo. Quem abriu este endereço direto vai ao versículo. */
  const voltar = () => {
    const de = q.get('de')
    const antes = telaDeAntes()
    if (antes) history.go(-antes.passos)
    else router.push(de === 'inicio' ? '/' : enderecoLeitura({ ...pedido, de: lerOrigem(de) }))
  }
  // Um bloco unido, como Marcos 5:18-19, vai inteiro, com os dois números.
  const trecho = trechoDe(pedido.l, pedido.c, versos)
  const cortado = versos.find((v) => v.aviso === 'cortado')
  return (
    <div className={css.tudo}>
      <header className={css.topo}>
        <BotaoIcone rotulo="Voltar" nome="volta" onClick={voltar} />
        <h1>Compartilhar</h1>
      </header>
      {cap ? (
        <Imagem
          texto={textoDoTrecho(cap, trecho)}
          referencia={nomeTrecho(trecho)}
          versao={versao}
          citacao={citar(pedido.l, pedido.c, versos, infoVersao(versao).nome)}
          aviso={cortado && `Nesta edição, falta o fim de ${nomeTrecho({ ...pedido, vs: [cortado.v] })}.`}
          aoVoltar={voltar}
        />
      ) : (
        <p className={css.espera} role="status">
          Abrindo {nomeTrecho(pedido)}
        </p>
      )}
    </div>
  )
}
