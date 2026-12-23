'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { avisar } from '@/componentes/Avisos'
import { Botao } from '@/componentes/Botao'
import { lerEndereco } from '@/componentes/leitura/endereco'
import { Abrindo, Problema } from '@/componentes/leitura/Estados'
import { TelaCapitulo, type Aberto } from '@/componentes/leitura/TelaCapitulo'
import { versoDoHistorico } from '@/componentes/leitura/usePosicao'
import { useDeOnde } from '@/componentes/leitura/VoltarAoJogo'
import { useAjustes } from '@/dados/ajustes'
import { banco, capitulosLidos, doCapitulo, insistir, useNaoGuarda, VAZIO } from '@/dados/banco'
import { carregarCapitulo } from '@/dados/biblia'
import { anotarAntes } from '@/dados/caminho'
import { trocarVersao } from '@/dados/semInternet'
import { infoLivro } from '@/nucleo/livros'
import { enderecoLeitura, formatar, totalCapitulos } from '@/nucleo/referencia'
import { acharVerso } from '@/nucleo/texto'
import { versosDoTrecho } from '@/nucleo/trecho'
import { infoVersao, type IdVersao } from '@/nucleo/versoes'

/** A leitura nunca espera pelo que está guardado: sem resposta logo, segue sem. */
const semEsperar = <T,>(p: Promise<T>, reserva: T) => Promise.race([p.catch(() => reserva), new Promise<T>((ok) => setTimeout(ok, 1500, reserva))])

let jaAvisou = false

export function Leitor() {
  const q = useSearchParams()
  const [l, c, v] = [q.get('l'), q.get('c'), q.get('v')]
  const e = useMemo(() => lerEndereco(l, c, v), [l, c, v])
  const naoGuarda = useNaoGuarda()

  useEffect(() => {
    if (!naoGuarda || jaAvisou) return
    jaAvisou = true
    avisar('Este aparelho não está deixando guardar marcações nem onde você parou. Dá para ler normalmente.', { rotulo: 'Entendi', fazer: () => {} })
  }, [naoGuarda])

  if (e.tipo === 'erro') return <Problema {...e} />
  return <Livro l={e.l} c={e.c} vs={e.vs} aviso={e.aviso} />
}

function Livro({ l, c, vs, aviso }: { l: string; c?: number; vs?: readonly number[]; aviso?: string }) {
  const [aberto, setAberto] = useState<(Aberto & { chave: string; focar: boolean }) | null>(null)
  const [demorou, setDemorou] = useState<string>()
  const [falhou, setFalhou] = useState<string>()
  const [tentativa, setTentativa] = useState(0)
  const primeiro = useRef(true)
  const avisado = useRef('')
  const de = useDeOnde()
  const { versao } = useAjustes()
  const chave = `${l}.${c}.${vs}.${tentativa}`
  useEffect(anotarAntes, [chave])

  useEffect(() => {
    let vivo = true
    if (!c) {
      // Sem capítulo no endereço, continua de onde a pessoa parou neste livro.
      void semEsperar(insistir(() => banco.posicoes.get(l)), undefined).then((p) => {
        if (!vivo) return
        const parou = p && p.c >= 1 && p.c <= totalCapitulos(l) ? p : null
        history.replaceState({ antes: history.state?.antes, verso: parou?.v }, '', enderecoLeitura({ l, c: parou?.c ?? 1, de }))
      })
      return () => {
        vivo = false
      }
    }
    // Enquanto o próximo capítulo chega rápido, o atual continua na tela, sem piscar.
    const espera = setTimeout(() => setDemorou(chave), 250)
    Promise.all([carregarCapitulo(l, c, versao), semEsperar(doCapitulo(l, c), VAZIO), semEsperar(capitulosLidos(l), new Set<number>())]).then(
      ([cap, dados, lidos]) => {
        if (!vivo) return
        clearTimeout(espera)
        const parou = versoDoHistorico()
        const pedidos = parou === undefined && vs ? versosDoTrecho(cap, { l, c, vs }).map((x) => x.v) : []
        setAberto((a) =>
          // Só a versão mudou: a tela é a mesma, com outro texto.
          a?.chave === chave ? { ...a, versao, cap } : { chave, l, c, versao, cap, dados, lido: lidos.has(c), alvo: parou ? acharVerso(cap, parou)?.v : pedidos[0], pedidos, focar: !primeiro.current },
        )
        primeiro.current = false
        if (aviso && avisado.current !== chave) avisar(aviso)
        avisado.current = chave
      },
      () => vivo && setFalhou(chave),
    )
    return () => {
      vivo = false
      clearTimeout(espera)
      // Quem sai e volta encontra o livro, não o erro de antes.
      setFalhou(undefined)
    }
  }, [chave, l, c, vs, versao, aviso, de])

  const deuErro = falhou === chave
  useEffect(() => {
    if (!deuErro) return
    const voltou = () => setTentativa((n) => n + 1)
    addEventListener('online', voltou)
    return () => removeEventListener('online', voltou)
  }, [deuErro])

  if (deuErro) return <NaoAbriu l={l} versao={versao} aoTentar={() => setTentativa((n) => n + 1)} />
  if (!aberto || (aberto.chave !== chave && demorou === chave)) return <Abrindo l={l} titulo={c ? formatar({ l, c }) : infoLivro(l)?.nome} versao={versao} />
  const { chave: unica, ...resto } = aberto
  return <TelaCapitulo key={unica} {...resto} />
}

function NaoAbriu({ l, versao, aoTentar }: { l: string; versao: IdVersao; aoTentar: () => void }) {
  const nome = infoLivro(l)?.nome
  const extra = versao !== 'blivre' && infoVersao(versao).curto
  const semInternet = navigator.onLine === false
  return (
    <Problema
      l={l}
      titulo={semInternet ? `${nome} ainda não está neste aparelho${extra ? `, na ${extra}` : ''}` : `Não deu para abrir ${nome}`}
      texto={semInternet ? 'Você está sem internet. Quando ela voltar, o livro abre e fica guardado para ler a qualquer hora.' : 'A internet pode ter falhado no caminho. Se aparecer o aviso de nova versão, toque em Atualizar. O que você marcou e anotou continua guardado.'}
      acao="Escolher outro livro"
      aoTentar={aoTentar}
      outra={
        extra && (
          <Botao variante="contorno" onClick={() => trocarVersao('blivre')}>
            Ler na Bíblia Livre
          </Botao>
        )
      }
    />
  )
}
