import { avisar } from './Avisos'

/**
 * Desfaz. O que saiu só existe nesta tela: se não deu, o aviso espera a pessoa tentar de novo, sem prazo.
 * `desfazer` responde falso ou nulo, ou falha, quando não deu.
 */
export async function voltarAtras(desfazer: () => Promise<unknown>, feito?: () => void) {
  const deu = await desfazer().then(
    (r) => r !== false && r !== null,
    () => false,
  )
  if (deu) feito?.()
  else avisar('Não deu para voltar atrás.', { rotulo: 'Tentar de novo', fazer: () => void voltarAtras(desfazer, feito) }, 'antes')
}
