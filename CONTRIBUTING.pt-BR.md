# Como contribuir com o punk-office

[English](CONTRIBUTING.md)

Obrigado por ajudar. O punk-office é um escritório 3D no navegador que mostra ao vivo as suas sessões do Claude Code, de uma máquina ou de várias em uma rede privada. É um projeto independente, sem afiliação, endosso ou patrocínio da Anthropic.

Ao participar, você concorda com o [Código de Conduta](CODE_OF_CONDUCT.md). Problemas de segurança não vão para issues públicas: veja o [SECURITY.md](SECURITY.md).

## Preparação

Você precisa do Node.js 20 ou mais recente. O CLI `claude` só é necessário para criar agentes e mandar mensagens pelo escritório.

```bash
npm ci
npm start
```

Abra http://localhost:4545 e digite a chave de acesso: ela é mostrada na primeira subida e fica em `office.key`, ignorado pelo git. Use `PORT` para trocar a porta, por exemplo para manter a sua instância do dia a dia rodando enquanto trabalha:

```bash
PORT=4600 npm start
```

Não há etapa de build. O servidor roda em Node.js puro e o navegador carrega os arquivos de `public/` como módulos ES. Reinicie o servidor depois de mudar código do servidor; recarregue a página depois de mudar `public/`.

O [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (em inglês) explica o caminho dos dados, dos transcripts até a tela.

## Antes de abrir um pull request

1. Rode `npm run check`, que verifica a sintaxe de todos os arquivos JavaScript. O CI roda o mesmo comando.
2. Ainda não há testes automatizados: exercite a mudança no navegador e conte no pull request o que foi feito.
3. Em mudanças visuais, anexe prints de antes e depois, em desktop e celular, só com dados inventados.
4. Atualize o `CHANGELOG.md` quando quem usa for perceber a mudança.

## Regras

- Mantenha simples: sem framework, sem ferramenta de build e sem nova dependência de execução antes de discutir em uma issue.
- Sem comentários no código. Prefira nomes e funções pequenas que se explicam.
- Siga o estilo do arquivo editado: módulos ES, dois espaços, aspas simples, sem ponto e vírgula.
- Mensagens de commit em inglês, no imperativo.
- Os textos da interface estão em português do Brasil. Mantenha os novos no mesmo padrão.
- Um assunto por pull request.

## Cuidados de segurança

Algumas mudanças pedem atenção redobrada, porque o servidor inicia processos que editam arquivos e rodam comandos:

- O servidor deve continuar escutando em `127.0.0.1`, a menos que `HOST` diga outra coisa, recusando valores de `Host` inesperados e com a chave de acesso ligada por padrão.
- Rotas que alteram estado ou devolvem a saída de um agente devem manter a checagem de chave de acesso, token e origem. Só a tela de entrada, o `/healthz` e o `/entrar` são públicos.
- Nunca inicie processos por um shell e nunca deixe um dado da requisição virar uma opção própria na linha de comando.
- Texto vindo dos transcripts não é confiável. Coloque na página como texto, nunca como HTML.
- Não envie ao navegador mais conteúdo dos transcripts do que a funcionalidade precisa.

## Como relatar bugs

Use o formulário de bug. O formato dos transcripts não é documentado, então informe a versão do Claude Code. Remova nomes de projeto, caminhos, prompts e qualquer dado privado de logs e prints antes de publicar.

## Licença

As contribuições são publicadas sob a [Licença MIT](LICENSE).
