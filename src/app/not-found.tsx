import type { Metadata } from 'next'
import { Botao } from '@/componentes/Botao'
import { Pagina } from '@/componentes/Pagina'
import { Tecido } from '@/componentes/Tecido'
import css from './not-found.module.css'

export const metadata: Metadata = { title: 'Página não encontrada' }

const FIOS = ['var(--acafrao)', 'var(--mate)', 'var(--urucum)', 'var(--algodao)', 'var(--pau)']

/** Vira o 404.html, que o servidor mostra para qualquer endereço que não existe. */
export default function NaoExiste() {
  return (
    <Pagina>
      {/* O pano com um pedaço por tecer. */}
      <div className={css.pano} aria-hidden="true">
        <Tecido pesos={[5, 2, 6, 3, 7]} cores={FIOS} altura={132} />
        <i />
        <Tecido pesos={[4, 7, 2]} cores={FIOS.toReversed()} altura={132} />
      </div>
      <section className={css.texto}>
        <h1>Esta página não existe</h1>
        <p>O endereço pode ter mudado ou estar com uma letra trocada. O que você guardou no app continua aqui.</p>
        <div className={css.botoes}>
          <Botao href="/">Ir para o Início</Botao>
          <Botao variante="ler" href="/biblia">
            Ler na Bíblia
          </Botao>
        </div>
      </section>
    </Pagina>
  )
}
