import type { CSSProperties, ReactNode } from 'react'
import { Navegacao } from './Navegacao'
import css from './Pagina.module.css'

/** Moldura das telas. `sozinha` esconde o menu no celular, para ler sem distração. */
export function Pagina({ children, largura = 640, sozinha = false }: { children: ReactNode; largura?: number; sozinha?: boolean }) {
  return (
    <>
      <main className={`${css.pagina} ${sozinha ? css.sozinha : ''}`} style={{ '--largura': `${largura}px` } as CSSProperties}>
        <div className={css.miolo}>{children}</div>
      </main>
      <div data-menu={sozinha ? 'largo' : 'sempre'}>
        <Navegacao />
      </div>
    </>
  )
}
