import Link from 'next/link'
import { lerTrecho, nomeTrecho } from '@/nucleo/trecho'
import { Icone } from '../Icone'
import { useEnderecoDoTrecho } from '../jogo/Retorno'
import css from './ListaDeTrechos.module.css'

/** O fim da memória e do caça-palavras: cada item inteiro é o link para a leitura. */
export function ListaDeTrechos({ titulo, itens }: { titulo: string; itens: { texto: string; apoio?: string; ref: string }[] }) {
  const endereco = useEnderecoDoTrecho()
  return (
    <section className={css.lista}>
      <h2>{titulo}</h2>
      <ul>
        {itens.map((x) => (
          <li key={x.ref + x.texto}>
            <Link href={endereco(x.ref)}>
              <span className={x.apoio ? '' : css.junto}>
                <strong>{x.texto}</strong>
                {x.apoio && <span className={css.apoio}>{x.apoio}</span>}
                <span className={css.ler}>Ler {nomeTrecho(lerTrecho(x.ref)!)}</span>
              </span>
              <Icone nome="avanca" tamanho={20} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
