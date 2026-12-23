import { Botao, BotaoIcone } from '@/componentes/Botao'
import { Escolha } from '@/componentes/Controles'
import { Folha } from '@/componentes/Folha'
import { Icone } from '@/componentes/Icone'
import { mudarAjustes } from '@/dados/ajustes'
import type { Fala, MotivoVoz } from '@/dados/voz'
import folhas from './Folhas.module.css'
import css from './Leitura.module.css'

const RITMOS = [
  { valor: 0.8, nome: 'Devagar' },
  { valor: 1, nome: 'Normal' },
  { valor: 1.25, nome: 'Rápida' },
] as const

/** Controles da voz, presos na base enquanto a leitura acontece. */
export function Controles({
  fala,
  nome,
  ritmo,
  repetir,
  repetindo,
  aoPausar,
  aoContinuar,
  aoParar,
  aoAchar,
  aoVoltar,
  aoRepetir,
}: {
  fala: Fala
  nome: string
  ritmo: 0.8 | 1 | 1.25
  /** O que o botão de repetir repete. */
  repetir: 'versículo' | 'trecho' | 'capítulo'
  repetindo: boolean
  aoPausar: () => void
  aoContinuar: () => void
  aoParar: () => void
  aoAchar: () => void
  aoVoltar: () => void
  aoRepetir: () => void
}) {
  const lendo = fala.estado === 'falando'
  return (
    <section className={css.voz} aria-label="Leitura em voz alta" data-cobre>
      <div className={css.fita} aria-hidden="true" />
      <div className={css.vozLinha}>
        {fala.v === null ? (
          <p role="status">Preparando a voz</p>
        ) : fala.falhou ? (
          <p role="alert">A voz parou</p>
        ) : (
          <button type="button" className={css.achar} onClick={aoAchar}>
            {nome}
          </button>
        )}
        <Botao variante="principal" icone={lendo ? 'pausa' : 'som'} disabled={fala.v === null} onClick={lendo ? aoPausar : aoContinuar} className={css.tocar}>
          {fala.estado === 'pausada' ? 'Continuar' : 'Pausar'}
        </Botao>
        <BotaoIcone rotulo="Parar" nome="fecha" onClick={aoParar} />
      </div>
      <div className={css.vozMais}>
        <button type="button" disabled={fala.v === null} onClick={aoVoltar}>
          Voltar um versículo
        </button>
        <button type="button" disabled={fala.v === null} aria-pressed={repetindo} onClick={aoRepetir}>
          {repetindo && <Icone nome="certo" tamanho={18} traco={3} />}
          Repetir {repetir}
        </button>
        <div className={css.ritmo}>
          <Escolha titulo="Velocidade" opcoes={RITMOS} valor={ritmo} aoMudar={(voz) => mudarAjustes({ voz })} />
        </div>
      </div>
    </section>
  )
}

/** Explica o que fazer quando o aparelho não tem como ler em português. */
export function SemVoz({ motivo, aoTentar, aoFechar }: { motivo: MotivoVoz; aoTentar: () => void; aoFechar: () => void }) {
  if (motivo === 'sem-suporte')
    return (
      <Folha titulo="Este navegador não lê em voz alta" aoFechar={aoFechar} className={folhas.folha}>
        <p>Abra o Grão a Grão no Chrome, no Safari ou no Edge para ouvir. O resto do app funciona igual aqui.</p>
      </Folha>
    )
  return (
    <Folha titulo="Falta uma voz em português" aoFechar={aoFechar} className={folhas.folha}>
      <div className={folhas.pilha}>
        <p>O app usa a voz do próprio aparelho, e não achou nenhuma em português. Dá para instalar de graça nos ajustes:</p>
        <ul className={folhas.passos}>
          <li>
            <strong>Android</strong> Acessibilidade, Conversão de texto em voz. Baixe os dados de voz em português do Brasil.
          </li>
          <li>
            <strong>iPhone e iPad</strong> Acessibilidade, Conteúdo Falado, Vozes. Escolha Português.
          </li>
          <li>
            <strong>Windows</strong> Hora e idioma, Fala, Adicionar vozes. Escolha Português (Brasil).
          </li>
        </ul>
        <p className="sub">Os nomes podem mudar um pouco de um aparelho para outro.</p>
        <Botao cheio onClick={aoTentar}>
          Tentar de novo
        </Botao>
      </div>
    </Folha>
  )
}
