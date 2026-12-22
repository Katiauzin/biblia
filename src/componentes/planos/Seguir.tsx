import { useState } from 'react'
import { comecar, hojeNoPlano, seguir, type Andamento, type Desfazer, type Ritmo } from '@/dados/planos'
import { minutosMantendo, noMeuRitmo, type PlanoAtivo } from '@/nucleo/planos'
import { avisar } from '../Avisos'
import { minutos, ate } from './fichas'
import css from './Seguir.module.css'

type Como = Ritmo | 'novo'
const FEITO: Record<Como, string> = {
  ritmo: 'Você continua de onde parou',
  data: 'A data final continua a mesma',
  hoje: 'Você segue a partir de hoje',
  novo: 'O plano voltou ao dia 1',
}

/**
 * Depois de uma pausa. A escolha vale na hora, e o cartão do plano mostra como fica.
 * As opções continuam aqui até a pessoa sair da tela, para ela comparar e trocar de ideia.
 */
export function Seguir({ a, hoje }: { a: Andamento; hoje: number }) {
  const [escolha, setEscolha] = useState<{ como: Como; base: PlanoAtivo; desfazer: Desfazer } | null>(null)
  if (!escolha && !hojeNoPlano(a, hoje).parados) return null

  const { plano, lidos } = a
  const base = escolha?.base ?? a.ativo
  const total = plano.dias.length
  const completos = plano.dias.filter((d) => d.t.every((t) => lidos.has(t))).length
  const ritmo = hojeNoPlano({ ...a, ativo: noMeuRitmo(plano, base, lidos, hoje) }, hoje).fim
  const mantendo = minutosMantendo(plano, base, lidos, hoje)
  const opcoes: [Como, string, string][] = [
    ['ritmo', 'Continuar de onde parei', `Um dia por vez, até ${ate(ritmo, hoje)}`],
    // Depois da data final, não há mais data para manter nem leitura de hoje para seguir.
    ...(mantendo === null
      ? ([['novo', 'Começar de novo', 'O plano volta ao dia 1']] as [Como, string, string][])
      : ([
          ['data', 'Manter a data final', `Até ${ate(base.inicio + total - 1, hoje)}, com cerca de ${minutos(mantendo)} por dia`],
          ['hoje', 'Seguir a partir de hoje', 'Os outros trechos ficam guardados em Ler depois'],
        ] as [Como, string, string][])),
  ]

  async function escolher(como: Como) {
    if (escolha?.como === 'novo') await escolha.desfazer()
    const desfazer = como === 'novo' ? await comecar(plano.id) : await seguir(plano.id, como, base)
    if (!desfazer) return void avisar('Não deu para guardar neste aparelho.')
    const voltar = async () => {
      const deu = await desfazer()
      if (deu) setEscolha(null)
      else avisar('Não deu para desfazer.')
      return deu
    }
    setEscolha({ como, base, desfazer: voltar })
    avisar(FEITO[como], { rotulo: 'Desfazer', fazer: () => void voltar() })
  }

  return (
    <section className={css.seguir}>
      <h2 id="seguir">Como você quer seguir?</h2>
      <p className="sub">
        {completos > 0 && `Você já leu ${completos} dos ${total} dias. `}
        Escolha o ritmo que combina com você.
      </p>
      <div role="radiogroup" aria-labelledby="seguir">
        {opcoes.map(([como, nome, apoio]) => (
          <label key={como} className={css.opcao}>
            <input type="radio" name="seguir" checked={escolha?.como === como} onChange={() => escolher(como)} />
            <span>
              <b>{nome}</b>
              <small>{apoio}</small>
            </span>
          </label>
        ))}
      </div>
    </section>
  )
}
