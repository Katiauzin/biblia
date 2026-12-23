import { readFile } from 'node:fs/promises'
import type { Metadata } from 'next'
import Link from 'next/link'
import { BotaoIcone } from '@/componentes/Botao'
import { Marca } from '@/componentes/Marca'
import { Pagina } from '@/componentes/Pagina'
import { Tecido } from '@/componentes/Tecido'
import { TRADUCAO } from '@/dados/biblia'
import { ordemLivro } from '@/nucleo/livros'
import { enderecoLeitura, formatar, lerCodigo } from '@/nucleo/referencia'
import type { CorrecaoPublicada } from '@/nucleo/tipos'
import digitacao from '../../../conteudo/digitacao-blivre.json'
import pacote from '../../../package.json'
import { Digitacao } from './Digitacao'
import { OutrasVersoes } from './OutrasVersoes'
import css from './sobre.module.css'

export const metadata: Metadata = { title: 'Sobre' }

const { autores, correcoes, descricao, fonte, fonteAnterior, licenca, livros, nome, sigla, site, versao } = TRADUCAO
const TRAMA = ['var(--pau)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)', 'var(--mate)']

const TIPOS: { tipo: CorrecaoPublicada['tipo']; titulo: string; sobre: string }[] = [
  { tipo: 'revisao', titulo: 'Completados com a revisão anterior', sobre: 'Estavam cortados ou vazios. O versículo inteiro foi trocado pelo da revisão anterior da mesma tradução.' },
  { tipo: 'cortado', titulo: 'Incompletos nas duas revisões', sobre: 'Ficam como estão no original. Na leitura, um aviso mostra que falta o fim.' },
  { tipo: 'sentido', titulo: 'Palavras erradas ou que faltavam', sobre: 'O erro mudava o sentido. Trocamos só essas palavras, depois de comparar com a própria Bíblia Livre e com outras traduções. Na leitura, uma nota mostra como estava.' },
  { tipo: 'nota', titulo: 'Notas que estavam no meio do texto', sobre: 'Uma nota do tradutor, um pedaço dela ou um sinal estava dentro do versículo. Agora a nota inteira fica no lugar das notas.' },
  { tipo: 'unido', titulo: 'Versículos juntos', sobre: 'O original traz dois versículos em um só. O texto não mudou, só o número.' },
]

const dia = (iso: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso))
/** A licença das letras pede que o aviso e o texto dela acompanhem o app. */
const licencaDaLetra = (pasta: string) => readFile(`node_modules/@fontsource-variable/${pasta}/LICENSE`, 'utf8')

export default async function Tela() {
  const letras = [
    { nome: 'Andada Pro', uso: 'na leitura', autores: 'Huerta Tipográfica', url: 'https://github.com/huertatipografica/Andada', licenca: await licencaDaLetra('andada-pro') },
    { nome: 'Gabarito', uso: 'nos botões e títulos', autores: 'Naipe Foundry', url: 'https://github.com/naipefoundry/gabarito', licenca: await licencaDaLetra('gabarito') },
  ]
  return (
    <Pagina>
      <header className={css.topo}>
        <BotaoIcone rotulo="Voltar para Ajustes" nome="volta" href="/ajustes" />
        <h1>Sobre</h1>
      </header>

      <section className={css.capa} aria-labelledby="app">
        <Marca tamanho={96} />
        <h2 id="app">Grão a Grão</h2>
        <p>Um app para ler, buscar e marcar a Bíblia inteira em português, com ou sem internet.</p>
        <Tecido pesos={livros.map((l) => l.letras)} cores={TRAMA} altura={40} className={css.trama} />
      </section>

      <section className={css.bloco} aria-labelledby="tecido">
        <h2 id="tecido">Por que tecidos?</h2>
        <p>A palavra “texto” vem de “tecido”. Por isso, as faixas coloridas do app são panos feitos com o próprio texto da Bíblia: cada listra é uma palavra, um versículo ou um livro, e quanto maior ele é, mais larga ela fica.</p>
        <p>Nos planos e em Você, o pano começa sem cor e se pinta com o que você lê.</p>
      </section>

      <section className={css.bloco} aria-labelledby="texto">
        <h2 id="texto">Texto bíblico</h2>
        <dl className={css.ficha}>
          <dt>Edição</dt>
          <dd>
            {nome} ({sigla}), com {livros.length} livros. {descricao}.
          </dd>
          <dt>Autores</dt>
          <dd>{autores}</dd>
          <dt>Site dos autores</dt>
          <dd className={css.endereco}>{site}</dd>
          <dt>Licença</dt>
          <dd>
            <a href={licenca.url}>{licenca.nome}</a>
          </dd>
          <dt>Fonte</dt>
          <dd>
            <a href={fonte.url}>{fonte.nome}</a>, baixada em {dia(fonte.baixadaEm)}
          </dd>
          <dt>Usada para completar</dt>
          <dd>
            <a href={fonteAnterior.url}>{fonteAnterior.nome}</a>
          </dd>
        </dl>
      </section>

      <section className={`${css.bloco} ${css.fundo}`} aria-labelledby="mudou">
        <h2 id="mudou">O que mudou no texto</h2>
        <p>
          Em {correcoes.length} versículos, a fonte tinha algum problema. Aqui está o que fizemos em cada um. Também consertamos erros claros de digitação, sem mudar o sentido. No resto, só acertamos os espaços perto de pontuação e de hífen.
        </p>
        {TIPOS.map(({ tipo, titulo, sobre }) => {
          const daqui = correcoes.filter((c) => c.tipo === tipo).sort((a, b) => ordemLivro(a.ref.slice(0, 3)) - ordemLivro(b.ref.slice(0, 3)))
          return (
            <details key={tipo} className={css.grupo}>
              <summary>
                <h3>{titulo}</h3>
                <span>{daqui.length}</span>
              </summary>
              <p className="sub">{sobre}</p>
              <ul>
                {daqui.map((c) => (
                  <Correcao key={c.ref} c={c} />
                ))}
              </ul>
            </details>
          )
        })}
        <details className={css.grupo}>
          <summary>
            <h3>Erros de digitação</h3>
            <span>{digitacao.length}</span>
          </summary>
          <p className="sub">Letra ou palavra trocada, repetida ou que faltava, concordância, espaço e pontuação. Só entrou o que não deixa dúvida. O que podia ter outra leitura ficou como está na fonte.</p>
          <Digitacao />
        </details>
      </section>

      <OutrasVersoes />

      <section className={css.bloco} aria-labelledby="sinais">
        <h2 id="sinais">Sinais na leitura</h2>
        <h3>Palavras em itálico</h3>
        <p>Só na Bíblia Livre. Foram acrescentadas pelos tradutores para a frase ficar clara em português. Não estão no texto antigo.</p>
        <h3>Observação no fim das cartas</h3>
        <p>No fim de 14 cartas, um trecho em letra menor diz de onde a carta foi escrita ou quem a levou. Ele não faz parte do versículo e não vai junto quando você copia, compartilha ou ouve.</p>
        <h3>Notas do tradutor</h3>
        <p>
          Um sinal no meio do versículo abre a nota. Ela pode trazer outra tradução possível ou uma explicação. Algumas notas citam siglas. Os tradutores usam essas siglas para indicar edições do texto antigo.
        </p>
      </section>

      <section className={css.bloco} aria-labelledby="jogos">
        <h2 id="jogos">Perguntas, lições e jogos</h2>
        <p>Foram escritos com a ajuda de inteligência artificial e conferidos no texto da Bíblia Livre. Em caso de dúvida, vale o que está na Bíblia.</p>
      </section>

      <section className={`${css.bloco} ${css.fundo}`} aria-labelledby="privacidade">
        <h2 id="privacidade">Privacidade</h2>
        <p>O app não tem login nem anúncio e não acompanha o que você faz. O que você lê, marca, favorita e anota fica só neste aparelho, e o que você ganha nos jogos também.</p>
        <p>
          Só quando você joga com amigos pela internet alguma coisa sai daqui: o nome que você escolheu, o seu pano e as suas respostas vão para o servidor do app. Quem está na sala vê o nome, o pano e os pontos. Tudo isso se apaga sozinho em até dois dias.
        </p>
        <p>Fora isso, a internet só serve para baixar o app e o texto da Bíblia.</p>
      </section>

      <section className={css.bloco} aria-labelledby="letras">
        <h2 id="letras">Letras</h2>
        {letras.map((l) => (
          <div key={l.nome} className={css.letra}>
            <p>
              <a href={l.url}>{l.nome}</a>, da {l.autores}, {l.uso}. Licença SIL Open Font License 1.1.
            </p>
            <details>
              <summary>Licença da {l.nome}, em inglês</summary>
              <pre lang="en" tabIndex={0} aria-label={`Licença da ${l.nome}`}>
                {l.licenca}
              </pre>
            </details>
          </div>
        ))}
      </section>

      <p className={`sub ${css.versao}`}>
        Versão do app: {pacote.version}
        <br />
        Versão do texto: {versao}
      </p>
    </Pagina>
  )
}

function Correcao({ c }: { c: CorrecaoPublicada }) {
  const ref = lerCodigo(c.ref)!
  const igual = c.antes === c.depois
  return (
    <li className={css.correcao}>
      <h4>
        <Link href={enderecoLeitura(ref)}>{formatar(ref)}</Link>
      </h4>
      <dl>
        {!igual && (
          <>
            <dt>Antes</dt>
            <dd className={css.verso}>{c.antes || <i>Vazio</i>}</dd>
          </>
        )}
        <dt>{igual ? 'Como aparece' : 'Depois'}</dt>
        <dd className={css.verso}>{c.depois}</dd>
        <dt>Motivo</dt>
        <dd>{c.motivo}</dd>
      </dl>
    </li>
  )
}
