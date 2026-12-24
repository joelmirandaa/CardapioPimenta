// Máscaras de preenchimento: formatam o campo enquanto a pessoa digita.

const soDigitos = (texto) => texto.replace(/\D/g, '');

/** (00) 00000-0000 para celular (11 dígitos) ou (00) 0000-0000 para fixo (10 dígitos). */
export function formatarTelefone(texto) {
  const d = soDigitos(texto).slice(0, 11);

  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;

  const meio = d.length === 11 ? 5 : 4;
  const ddd = `(${d.slice(0, 2)}) `;

  if (d.length <= 2 + meio) return ddd + d.slice(2);
  return `${ddd}${d.slice(2, 2 + meio)}-${d.slice(2 + meio)}`;
}

/** 00.000.000/0000-00 */
export function formatarCnpj(texto) {
  const d = soDigitos(texto).slice(0, 14);
  const partes = [
    [0, 2, ''],
    [2, 5, '.'],
    [5, 8, '.'],
    [8, 12, '/'],
    [12, 14, '-'],
  ];

  return partes
    .filter(([inicio]) => d.length > inicio)
    .map(([inicio, fim, separador]) => separador + d.slice(inicio, fim))
    .join('');
}

/**
 * Liga a máscara ao campo. O cursor fica depois do mesmo dígito em que estava,
 * para que editar no meio do número não jogue o cursor para o fim.
 */
export function aplicarMascara(campo, formatar) {
  campo.addEventListener('input', () => {
    const cursor = campo.selectionStart ?? campo.value.length;
    const digitosAntes = soDigitos(campo.value.slice(0, cursor)).length;
    const formatado = formatar(campo.value);

    campo.value = formatado;

    let posicao = 0;
    let contados = 0;
    while (posicao < formatado.length && contados < digitosAntes) {
      if (/\d/.test(formatado[posicao])) contados += 1;
      posicao += 1;
    }
    campo.setSelectionRange(posicao, posicao);
  });
}
