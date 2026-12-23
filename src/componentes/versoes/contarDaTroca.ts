import { precisaContarDaTroca, viuATroca } from '@/dados/versaoQueSaiu'
import { BASE, infoVersao } from '@/nucleo/versoes'
import { avisar } from '../Avisos'

/** Conta que o texto mudou a quem lia em uma versão que saiu do app. Espera a pessoa fechar, e não volta mais. */
export async function contarDaTroca() {
  if (await precisaContarDaTroca()) avisar(`Agora o app usa a ${infoVersao(BASE).curto}. Suas marcações e anotações continuam nos mesmos versículos.`, { rotulo: 'Entendi', fazer: viuATroca, soFecha: true }, true)
}
