'use client'
import { BASE } from '@/nucleo/versoes'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import dias from '../../../conteudo/versiculos-do-dia.json'
import { banco, favoritar, insistir } from '@/dados/banco'
import { useFio } from '@/dados/fio'
import { diaCorrido, doDia } from '@/nucleo/calendario'
import { referenciaDe } from '@/nucleo/citacao'
import { parteEscolhida } from '@/nucleo/fio'
import { codigo, enderecoLeitura, formatar, lerCodigo } from '@/nucleo/referencia'
import { acharVerso, pesosDasPalavras, textoDe } from '@/nucleo/texto'
import { avisar } from '../Avisos'
import { Botao, BotaoIcone } from '../Botao'
import { Icone } from '../Icone'
import { pedirCortina } from '../jogo/Cortina'
import { Tecido } from '../Tecido'
import { TextoDoVerso } from './TextoDoVerso'
import { useCapitulo } from './useCapitulo'
import { useListras } from './useListras'
import css from './VersiculoDoDia.module.css'

const FIOS = ['var(--acafrao)', 'var(--algodao)', 'var(--mate)', 'var(--urucum)']
/** A letra diminui antes de o versículo passar da altura guardada para ele, em um celular de 390. */
const tamanho = (letras: number) => (letras <= 90 ? 'curto' : letras <= 140 ? 'medio' : 'longo')

/** O versículo de hoje e o começo do fio dele: ler, pensar e orar. Depois de feito, fica à vista a parte que a pessoa escolheu. */
export function VersiculoDoDia({ hoje }: { hoje: Date | null }) {
  const pedido = hoje && lerCodigo(doDia(dias, hoje) ?? '')
  const fio = useFio(hoje && diaCorrido(hoje))
  const feito = fio?.passo === 'pronto'
  const parte = feito && fio.de !== undefined && fio.versao ? fio : undefined
  const { cap: principal, erro: semPrincipal, tentar } = useCapitulo(pedido?.l, pedido?.c)
  // A parte foi escolhida no texto de uma versão. Se ele não abrir, fica o versículo inteiro na versão principal.
  const naOutra = useCapitulo(parte && pedido?.l, pedido?.c, parte?.versao)
  const cap = fio === undefined || (parte && !naOutra.cap && !naOutra.erro) ? undefined : (naOutra.cap ?? principal)
  const verso = pedido && cap && acharVerso(cap, pedido.v)
  const erro = semPrincipal && !verso
  const escolha = naOutra.cap && parte
  const [explica, explicar] = useListras()
  const ref = pedido && verso ? { ...pedido, v: verso.v } : pedido
  const cod = ref ? codigo(ref) : ''
  const favorito = useLiveQuery(async () => Boolean(cod && (await insistir(() => banco.favoritos.get(cod)).catch(() => undefined))), [cod], false)
  const texto = verso ? textoDe(verso) : ''
  const frase = escolha ? parteEscolhida(texto, escolha) : texto
  // As palavras escolhidas ficam com a cor cheia.
  const cores = escolha ? (i: number) => (i >= escolha.de! && i <= escolha.ate! ? FIOS[i % 4] : `color-mix(in srgb, ${FIOS[i % 4]} 34%, var(--bloco))`) : FIOS

  async function mudarFavorito() {
    if (!ref) return
    const sim = !favorito
    if (!(await favoritar([ref], sim))) avisar('Não deu para guardar neste aparelho.')
    else avisar(sim ? 'Guardado nos favoritos' : 'Tirado dos favoritos')
  }

  return (
    <section className={css.dia} aria-labelledby="dia" aria-busy={!verso && !erro} data-explica={explica}>
      <div className={css.fios}>
        {verso && (
          <button type="button" aria-label="O que são as listras" aria-expanded={explica} aria-controls="listras" onClick={explicar}>
            <Tecido key={cod} pesos={pesosDasPalavras(texto)} cores={cores} altura={92} tecer />
          </button>
        )}
      </div>
      <p id="listras" className={css.legenda} hidden={!verso || !explica}>
        Cada listra é uma palavra do versículo.
      </p>
      <h2 id="dia" className="so">
        Versículo do dia
      </h2>
      {verso && (
        <blockquote key={cod} data-tamanho={tamanho(frase.length)}>
          <p>{escolha ? frase : <TextoDoVerso verso={verso} />}</p>
        </blockquote>
      )}
      {erro && <p className={css.erro}>Não deu para abrir o versículo de hoje. Ele ainda não está neste aparelho e a internet não respondeu.</p>}
      {/* Antes de saber o versículo e o que já foi feito, os botões levariam a outro lugar. */}
      <div className={css.pe} data-espera={!pedido || (!erro && fio === undefined)}>
        <p className={css.ref}>
          <Link href={ref ? enderecoLeitura(ref) : '/biblia'}>
            <b>{pedido && (verso ? referenciaDe(pedido.l, pedido.c, [verso]) : formatar(pedido))}</b>
            <span className="so">, ler na Bíblia</span>
          </Link>
          {feito ? (
            <span className={css.feito}>
              <Icone nome="certo" tamanho={20} />
              Feito hoje
            </span>
          ) : (
            <span>versículo de hoje</span>
          )}
        </p>
        {!erro && (
          <div className={css.redondos}>
            <BotaoIcone rotulo="Compartilhar" nome="envia" href={`/compartilhar?ref=${cod}${escolha && escolha.versao !== BASE ? `&versao=${escolha.versao}` : ''}&de=inicio`} />
            <BotaoIcone rotulo="Favoritar" nome="favorito" cheio={favorito} aria-pressed={favorito} onClick={mudarFavorito} />
          </div>
        )}
        {erro ? (
          <Botao variante="claro" cheio onClick={tentar}>
            Tentar de novo
          </Botao>
        ) : feito ? (
          <Botao variante="contorno" cheio href="/fio?reler=1" onClick={pedirCortina}>
            Reler
          </Botao>
        ) : (
          <Botao variante="claro" cheio href="/fio" onClick={pedirCortina}>
            <span className={css.comecar}>
              {fio ? 'Continuar' : 'Ler, pensar e orar'} <small>{fio ? 'de onde você parou' : 'uns 3 minutos'}</small>
            </span>
          </Botao>
        )}
      </div>
    </section>
  )
}
