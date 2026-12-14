/** Erro cuja mensagem pode ser mostrada ao usuário. Qualquer outro erro vira "erro interno" na resposta. */
export class ErroPublico extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem);
    this.name = 'ErroPublico';
    this.status = status;
  }
}

export const respostaDeErro = (e) =>
  e instanceof ErroPublico ? { status: e.status, corpo: { erro: e.message } } : { status: 500, corpo: { erro: 'erro interno' } };
