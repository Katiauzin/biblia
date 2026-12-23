'use client'
import { useEffect, useState } from 'react'
import { TRADUCAO } from '@/dados/biblia'
import { iniciarDownload, pararDownload, recadoDaTroca, tudoPronto, useSemInternet, type SemInternet as Situacao } from '@/dados/semInternet'
import { Botao } from '../Botao'
import { Icone } from '../Icone'
import { Tecido } from '../Tecido'
import css from './SemInternet.module.css'
import geral from './voce.module.css'

const LETRAS = TRADUCAO.livros.map((l) => l.letras)
const megas = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6)).toLocaleString('pt-BR')} MB`
const TAMANHO = megas(TRADUCAO.livros.reduce((n, l) => n + l.bytes, 0))

function dizer(s: Situacao): { texto: string; botao?: string } {
  switch (s.estado) {
    case 'verificando':
      return { texto: 'Conferindo o que já está no aparelho.' }
    case 'baixando':
      return { texto: 'Guardando a Bíblia no aparelho.', botao: 'Parar' }
    case 'esperando':
      return { texto: `Seu aparelho está economizando dados. Guardar a Bíblia inteira usa cerca de ${TAMANHO}.`, botao: 'Guardar agora' }
    case 'sem-internet':
      return { texto: 'A internet parou no meio. O que já chegou está guardado. Se aparecer o aviso de nova versão, toque em Atualizar.', botao: 'Tentar de novo' }
    case 'sem-espaco':
      return { texto: 'Faltou espaço no aparelho. Libere um pouco e tente de novo.', botao: 'Tentar de novo' }
    case 'indisponivel':
      return { texto: 'Este navegador não deixou guardar a Bíblia. Se a aba for privada, abra o app em uma aba comum.', botao: 'Tentar de novo' }
    case 'parado':
      return { texto: 'Falta guardar uma parte da Bíblia.', botao: 'Continuar' }
    case 'pronto':
      if (tudoPronto(s)) return { texto: 'Pronto para usar sem internet' }
      return {
        texto: 'serviceWorker' in navigator ? 'Os livros já estão no aparelho. Falta guardar o próprio app, e isso acontece sozinho.' : 'Os livros já estão no aparelho, mas este navegador não guarda o app. Ele só abre com internet.',
      }
  }
}

export function SemInternet() {
  const s = useSemInternet()
  const pronto = tudoPronto(s)
  const { texto, botao } = dizer(s)
  const espaco = useEspaco(s.estado)
  return (
    <section className={`${geral.bloco} ${css.campo}`} aria-labelledby="sem-internet">
      <h2 id="sem-internet">Usar sem internet</h2>
      <p role="status" className={`${css.texto} ${pronto ? css.pronto : ''}`}>
        {pronto && <Icone nome="certo" traco={3} />}
        {recadoDaTroca(s) ?? texto}
      </p>
      <div role="progressbar" aria-label="Livros guardados no aparelho" aria-valuemin={0} aria-valuemax={s.total} aria-valuenow={s.livros} aria-valuetext={`${s.livros} de ${s.total} livros`}>
        <Tecido pesos={LETRAS} cores={(i) => (i < s.livros ? 'var(--acafrao)' : 'var(--falta)')} altura={34} vao={1} />
      </div>
      <div className={css.linha}>
        <p>
          <b>
            {s.livros} de {s.total} livros
          </b>
          <span>{espaco !== null && `Espaço usado: ${megas(espaco)}`}</span>
        </p>
        {botao && (
          <Botao variante="claro" className={css.botao} onClick={() => (s.estado === 'baixando' ? pararDownload() : void iniciarDownload(true))}>
            {botao}
          </Botao>
        )}
      </div>
    </section>
  )
}

/** Quanto o app ocupa no aparelho. Nulo onde o navegador não conta. Mede de novo quando a situação muda. */
function useEspaco(quando: unknown): number | null {
  const [bytes, setBytes] = useState<number | null>(null)
  useEffect(() => {
    navigator.storage?.estimate?.().then(
      (e) => setBytes(e.usage || null),
      () => {},
    )
  }, [quando])
  return bytes
}
