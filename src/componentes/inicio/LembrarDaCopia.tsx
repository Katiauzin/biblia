'use client'
import { guardarArquivo, lerGuardado } from '@/dados/backup'
import { useConsulta } from '@/dados/consulta'
import { adiarCopia, useConvemCopiar } from '@/dados/copia'
import { avisar } from '../Avisos'
import { Botao } from '../Botao'
import { Tecido } from '../Tecido'
import css from './LembrarDaCopia.module.css'

/** Para quem já tem muita coisa no aparelho e ainda não tem uma cópia. */
export const LembrarDaCopia = () => (useConvemCopiar() ? <Cartao /> : null)

function Cartao() {
  // Já lidos antes do toque: o iPhone só abre o compartilhamento logo depois dele.
  const dados = useConsulta(() => lerGuardado().catch(() => null), [], null)
  async function guardar() {
    if (!dados) return avisar('Não deu para ler o que está guardado neste aparelho.')
    const fim = await guardarArquivo(dados)
    if (fim === 'baixado') avisar('Cópia guardada. Procure por “grao-a-grao” nos downloads.')
    if (fim === 'enviado') avisar('Cópia guardada')
  }
  return (
    <section className={css.copia} aria-labelledby="copia">
      <Tecido pesos={[3, 1, 4, 2, 5, 1, 3, 2, 6, 1, 3, 2, 4]} cores={['var(--mate)', 'var(--acafrao)', 'var(--pau)', 'var(--algodao)', 'var(--anil)', 'var(--urucum)']} altura={64} />
      <h2 id="copia">Seu pano está grande. Quer guardar uma cópia?</h2>
      <p>Com ela, tudo volta se você trocar de aparelho ou limpar o navegador.</p>
      <div className={css.acoes}>
        <Botao disabled={dados === undefined} onClick={guardar}>
          Guardar uma cópia
        </Botao>
        <Botao variante="texto" onClick={adiarCopia}>
          Agora não
        </Botao>
      </div>
    </section>
  )
}
