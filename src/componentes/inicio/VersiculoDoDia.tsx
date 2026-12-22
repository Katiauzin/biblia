'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import dias from '../../../conteudo/versiculos-do-dia.json'
import { banco, favoritar } from '@/dados/banco'
import { enviarTexto } from '@/dados/compartilhar'
import { doDia } from '@/nucleo/calendario'
import { citar, referenciaDe } from '@/nucleo/citacao'
import { codigo, enderecoLeitura, formatar, lerCodigo } from '@/nucleo/referencia'
import { acharVerso, pesosDasPalavras, textoDe } from '@/nucleo/texto'
import { avisar } from '../Avisos'
import { Botao, BotaoIcone } from '../Botao'
import { Tecido } from '../Tecido'
import { TextoDoVerso } from './TextoDoVerso'
import { useCapitulo } from './useCapitulo'
import css from './VersiculoDoDia.module.css'

const FIOS = ['var(--acafrao)', 'var(--algodao)', 'var(--mate)', 'var(--urucum)']
const tamanho = (letras: number) => (letras <= 120 ? 'curto' : letras <= 190 ? 'medio' : 'longo')

export function VersiculoDoDia({ hoje }: { hoje: Date | null }) {
  const pedido = hoje && lerCodigo(doDia(dias, hoje) ?? '')
  const { cap, erro, tentar } = useCapitulo(pedido?.l, pedido?.c)
  const verso = pedido && cap && acharVerso(cap, pedido.v)
  const ref = pedido && verso ? { ...pedido, v: verso.v } : pedido
  const cod = ref ? codigo(ref) : ''
  const favorito = useLiveQuery(async () => Boolean(cod && (await banco.favoritos.get(cod).catch(() => undefined))), [cod], false)
  const texto = verso ? textoDe(verso) : ''

  async function compartilhar() {
    if (!pedido || !verso) return
    const fim = await enviarTexto(citar(pedido.l, pedido.c, [verso]))
    if (fim === 'copiado') avisar('Versículo copiado')
    if (fim === 'falhou') avisar('Não deu para compartilhar neste aparelho.')
  }

  async function mudarFavorito() {
    if (!ref) return
    const sim = !favorito
    if (!(await favoritar([ref], sim))) avisar('Não deu para guardar neste aparelho.')
    else avisar(sim ? 'Guardado nos favoritos' : 'Tirado dos favoritos')
  }

  return (
    <section className={css.dia} aria-labelledby="dia" aria-busy={!verso && !erro}>
      <div className={css.fios}>{verso && <Tecido key={cod} pesos={pesosDasPalavras(texto)} cores={FIOS} altura={92} tecer />}</div>
      <h2 id="dia" className="so">
        Versículo do dia
      </h2>
      {verso && (
        <blockquote key={cod} data-tamanho={tamanho(texto.length)}>
          <p>
            <TextoDoVerso verso={verso} />
          </p>
        </blockquote>
      )}
      {erro && <p className={css.erro}>Não deu para abrir o versículo de hoje. Ele ainda não está neste aparelho e a internet não respondeu.</p>}
      <p className={css.ref}>
        <b>{pedido && (verso ? referenciaDe(pedido.l, pedido.c, [verso]) : formatar(pedido))}</b>
        <span>versículo de hoje</span>
      </p>
      <div className={css.acoes}>
        {erro ? (
          <Botao variante="claro" onClick={tentar}>
            Tentar de novo
          </Botao>
        ) : (
          <>
            <Botao variante="claro" href={ref ? enderecoLeitura(ref) : '/biblia'}>
              Ler na Bíblia
            </Botao>
            <BotaoIcone className={css.redondo} rotulo="Compartilhar" nome="envia" onClick={compartilhar} />
            <BotaoIcone className={css.redondo} rotulo="Favoritar" nome="favorito" cheio={favorito} aria-pressed={favorito} onClick={mudarFavorito} />
          </>
        )}
      </div>
    </section>
  )
}
