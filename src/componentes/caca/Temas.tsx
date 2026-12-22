import { useEffect, useState } from 'react'
import { itensVistos } from '@/dados/jogo'
import { Icone } from '../Icone'
import { Barra } from '../jogo/Barra'
import { Campo } from '../jogo/Campo'
import { Tecido } from '../Tecido'
import { QUANTAS, TEMAS, type Partida } from './aba'
import css from './Temas.module.css'
import { useFocoNoTitulo } from './useFocoNoTitulo'

/** Cada tema tem o seu pano: as listras têm o tamanho das palavras dele. Sem açafrão, que some no campo. */
const PANOS = ['mate anil algodao urucum', 'pau urucum jenipapo algodao', 'anil algodao pau jenipapo', 'urucum mate algodao jenipapo', 'pau algodao anil urucum', 'jenipapo urucum algodao mate', 'anil mate algodao pau', 'urucum jenipapo pau algodao'].map((x) => x.split(' ').map((c) => `var(--${c})`))

export function Temas({ partidas, aoEscolher }: { partidas: Record<string, Partida>; aoEscolher: (id: string) => void }) {
  const titulo = useFocoNoTitulo()
  const [vistos, setVistos] = useState<Map<string, number>>()
  useEffect(() => {
    let vivo = true
    void itensVistos('caca').then((v) => vivo && setVistos(v))
    return () => void (vivo = false)
  }, [])
  return (
    <Campo cor="acafrao" largura={900}>
      <Barra titulo="Caça-palavras" />
      <h1 ref={titulo} tabIndex={-1} className={css.titulo}>
        Escolha um tema
      </h1>
      <ul className={css.temas}>
        {vistos &&
          TEMAS.map((t, i) => ({ t, i, visto: vistos.get(t.id) ?? 0 }))
            .sort((a, b) => a.visto - b.visto)
            .map(({ t, i, visto }) => {
              const p = partidas[t.id]
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => aoEscolher(t.id)}>
                    <Tecido pesos={t.palavras.map((w) => w.texto.length)} cores={PANOS[i % PANOS.length]} altura={18} />
                    <span className={css.nome}>
                      {t.titulo}
                      {p ? (
                        <small>
                          Continuar, {p.achadas.length} de {QUANTAS}
                        </small>
                      ) : (
                        visto > 0 && (
                          <small>
                            <Icone nome="certo" tamanho={16} traco={3.4} />
                            Já jogou
                          </small>
                        )
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
      </ul>
    </Campo>
  )
}
