import { readFile } from 'node:fs/promises'
import type { Metadata } from 'next'
import { BotaoIcone } from '@/componentes/Botao'
import { Marca } from '@/componentes/Marca'
import { Pagina } from '@/componentes/Pagina'
import { Tecido } from '@/componentes/Tecido'
import { TRADUCAO } from '@/dados/biblia'
import pacote from '../../../package.json'
import { Versoes } from './Versoes'
import css from './sobre.module.css'

export const metadata: Metadata = { title: 'Sobre' }

const { livros, versao } = TRADUCAO
const TRAMA = ['var(--pau)', 'var(--claro)', 'var(--jenipapo)', 'var(--urucum)', 'var(--mate)']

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

      <Versoes />

      <section className={css.bloco} aria-labelledby="notas">
        <h2 id="notas">Notas do tradutor</h2>
        <p>Um sinal no meio do versículo abre a nota. Ela pode trazer outra tradução possível ou uma explicação. As notas são de quem fez a tradução, e não do app.</p>
      </section>

      <section className={css.bloco} aria-labelledby="jogos">
        <h2 id="jogos">Perguntas, lições e jogos</h2>
        <p>Foram escritos com a ajuda de inteligência artificial e conferidos no texto da Nova Bíblia Viva. Em caso de dúvida, vale o que está na Bíblia.</p>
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
