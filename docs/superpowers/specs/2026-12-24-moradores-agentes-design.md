# Moradores como agentes fixos

Data: 2026-12-24. Status: aprovado em 2026-12-24.

## Intenção

Os personagens com nome do escritório hoje são cenário. Passam a ser agentes permanentes, de plantão: a pessoa escolhe um, escolhe a máquina e a pasta e manda qualquer tarefa (revisão, otimização, o que for). Cada morador lembra do que aprendeu, em qualquer máquina. Especialidades serão definidas depois.

## Objetivos

- Mandar tarefa a um morador escolhendo máquina, pasta e modelo.
- Continuar a conversa do mesmo morador no mesmo par máquina + pasta.
- Memória própria por morador, compartilhada entre máquinas e persistente a restart do hub.
- Parado não gasta nada: sem processo `claude` aberto.

## Fora do escopo

- Especialidades, ferramentas ou permissões diferentes por morador.
- Moradores conversando ou delegando entre si.
- Agendar ou enfileirar tarefas.
- Mudar o "+ Novo agente" e o comportamento das sessões comuns.

## Falhas que invalidam a entrega

- A memória de um morador crescer sem limite ou não poder ser vista e apagada.
- Uma tarefa ir para máquina ou pasta diferente da escolhida.
- O mesmo morador aparecer duplicado (figurante e sessão).

## Restrições

- Sem framework, banco ou etapa de build. Sem dependência nova.
- Valem os limites atuais: `ALLOW_RUN`, `AGENTS_ROOT`, 4 execuções por máquina.
- Textos de interface em português, como o resto.
- Coletores precisam ser atualizados junto com o hub.
- Segurança: com `OFFICE_AUTH=off`, quem alcançar o hub pode dar ordens aos moradores e editar a memória deles. Recomendado religar a chave; a decisão é de quem opera e não faz parte do código.

## Caminhos considerados

| | Como é | Troca |
| --- | --- | --- |
| A. Atalho | Clicar no morador abre "+ Novo agente" com o nome preenchido | Pequeno; esquece tudo entre tarefas |
| B. Conversa fixa | Uma conversa por morador + máquina + pasta | Lembra do projeto, não atravessa máquinas |
| **C. B + memória (escolhido)** | B, mais anotações guardadas no hub | É a mesma pessoa em todo lugar; mais trabalho |

## Desenho

### Quem vira agente

Todas as pessoas com nome em `residents.json`: moradores da banda, o `wanderer` e os convidados (`helper`, `rebel`). Pets não. A identidade é o nome; renomear no arquivo cria um morador sem memória. *(proposta)*

### Uso

Clicar no morador abre um painel: situação, máquina, pasta, modelo, tarefa, botão enviar, abrir chat, "conversa nova" e memória.

```
Duda        de plantão
Máquina [oficina ▾]  Pasta [punk-office ▾]  Modelo [▾]
Tarefa  [                                   ]
[Enviar]  [Abrir chat]  [Conversa nova]  [Memória]
```

### Conversas

O hub guarda, de forma persistente, morador + máquina + pasta → sessão. Sem registro, abre sessão nova com o nome do morador. Com registro, retoma, mesmo que a sessão já tenha saído da janela de `WINDOW_HOURS`. Se o transcript não existir mais, abre uma nova e avisa. Um morador pode trabalhar em vários pares ao mesmo tempo; no mesmo par, só uma tarefa por vez (a segunda é recusada).

### Memória

- Guardada no hub em `DATA_DIR`, uma lista de anotações por morador (texto, data, máquina, pasta).
- Quem escreve é o próprio agente: ao terminar, se aprendeu algo útil para outra vez, fecha a resposta com um bloco `<memoria>...</memoria>`. O sistema guarda o bloco e não o mostra no chat. *(proposta)*
- Toda sessão de morador recebe a memória ao abrir. Numa conversa retomada, recebe de novo se ela mudou desde a última mensagem.
- Vai apresentada como anotações, não como ordens, com instrução de não guardar segredos, chaves ou senhas.
- Limites: 1.000 caracteres por anotação, 8.000 por morador; passando disso, saem as mais antigas escritas pelo agente. Anotação escrita ou editada à mão nunca sai sozinha; se só elas já enchem o limite, a nova é recusada com aviso. *(proposta)*
- O painel permite ver, editar, apagar e acrescentar anotações.
- Risco aceito: uma anotação ruim, inclusive induzida por conteúdo de um repositório, segue o morador para outras máquinas. A mitigação é ela ser visível e apagável.

### No escritório

Trabalhando, o morador sai do que estava fazendo (banda, passeio) e vai para a sala da atividade; se está em vários pares, segue a atividade mais recente. Quando uma tarefa termina ou falha, ele vai para a Recepção, marcado como "terminei" ou "falhou", e fica lá até a pessoa abrir o chat daquela conversa. Sem nada em execução nem por ler, volta à vida normal. O "não lido" é guardado pelo hub e sobrevive a restart. Se uma conversa dele está em execução e outra por ler, aparece a que está em execução.

O painel lista as conversas do morador (máquina + pasta), com situação de cada uma, e abre o chat de qualquer uma. A sessão dele não vira um segundo personagem; na lista, nos filtros e nas contagens aparece com o nome do morador enquanto trabalha. Subagentes dele continuam como hoje.

## Critérios de aceite

1. Tarefa enviada a um morador abre sessão na máquina e pasta escolhidas.
2. Segunda tarefa no mesmo par continua a mesma conversa, inclusive horas depois e após restart do hub.
3. Algo anotado numa máquina é conhecido pelo morador em outra.
4. Anotação apagada no painel não vai mais para as sessões novas nem é reenviada.
5. Sem moradores configurados, nada muda no escritório.
6. Ao terminar ou falhar, o morador fica na Recepção até o chat da conversa ser aberto, inclusive após restart do hub.

## Fica com quem implementa

Formato dos arquivos, rotas, comandos hub ↔ coletor, divisão em módulos, detalhes visuais do painel e testes.
