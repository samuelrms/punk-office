# punk-office

[English](README.md)

**Suas sessões do Claude Code, vivas em um escritório 3D punk.**

Os terminais se acumulam, subagentes criam outros subagentes e um deles está esperando a sua resposta há dez minutos. O punk-office transforma isso em um lugar para olhar: cada sessão é um personagem, cada tipo de trabalho é uma sala e quem está esperando você salta aos olhos. Clique em um para ler o que ele vem dizendo, mande uma instrução ou ligue e converse.

Use em um computador só ou reúna todas as máquinas em que você trabalha em um único escritório, por uma VPN ou rede privada.

O punk-office é um projeto independente, sem afiliação, endosso ou patrocínio da Anthropic.

![O escritório visto de cima, à noite, com personagens de várias máquinas espalhados pelas salas](docs/screenshots/office.png)

Todos os nomes, máquinas e projetos das imagens são inventados.

## Sumário

- [O que tem](#o-que-tem)
- [Demonstração online](#demonstração-online)
- [Começo rápido em uma máquina](#começo-rápido-em-uma-máquina)
- [Várias máquinas em rede privada](#várias-máquinas-em-rede-privada)
- [HTTPS, chamada por voz e celular](#https-chamada-por-voz-e-celular)
- [Usando o escritório](#usando-o-escritório)
- [No celular](#no-celular)
- [Controles](#controles)
- [Configuração](#configuração)
- [Modelo de segurança](#modelo-de-segurança)
- [Como funciona](#como-funciona)
- [Solução de problemas](#solução-de-problemas)
- [Limites](#limites)
- [Contribuição e licença](#contribuição-e-licença)

## O que tem

- **Salas vivas.** Cada sala tem luz, objetos e som próprios, os personagens se mexem conforme o que estão fazendo e às vezes chove no quintal. O som começa desligado.
- **Dez pets caóticos.** Duas calopsitas, três gatos, três cachorros, um cabrito filhote e uma mini vaca andam soltos, brincam, brigam e aprontam com os bonecos. Clique em um para conhecê-lo, ou desligue todos no botão Pets.
- **Escritório 3D punk no navegador.** Salas acesas em uma cena noturna, feito com Three.js. Sem CDN e sem etapa de build.
- **Salas por atividade.** O personagem caminha até a sala do que o agente está fazendo agora.
- **Fumódromo.** Depois de 5 minutos parado, o personagem sai da copa e vai fumar lá fora.
- **Chat com os agentes.** Leia a conversa, com Markdown, diagramas e imagens, e mande instruções.
- **Chamada por voz.** Fale com um agente e ouça a resposta, com os recursos de voz do navegador.
- **Filtros.** Por máquina, por situação ou por nome, cargo e projeto.
- **Nome e cargo** para qualquer personagem. Continuam valendo depois de reiniciar.
- **Criar agentes pela sala.** Escolha máquina, pasta do projeto, nome, cargo, modelo e tarefa.
- **Várias máquinas.** Um hub sempre ligado reúne os agentes de todas elas, cada um com o nome e a cor da máquina onde roda.
- **Chave de acesso** ligada por padrão.

| Sala | Quando o personagem vai para lá |
| --- | --- |
| Biblioteca | Lendo e buscando arquivos ou na web |
| Código | Editando ou escrevendo arquivos |
| Terminal | Rodando comandos |
| Mesas | Pensando ou usando outra ferramenta |
| Reunião | Delegando para outros agentes |
| Integrações | Chamando uma ferramenta MCP |
| Recepção | Esperando a sua resposta ou a aprovação de um plano |
| Copa | Turno encerrado |
| Fumódromo | Parado há mais de 5 minutos |

![O fumódromo, do lado de fora do escritório](docs/screenshots/smoking-area.png)

## Demonstração online

[punkoffice.samuelramos.dev](https://punkoffice.samuelramos.dev) roda a mesma interface com máquinas e agentes inventados, inteira no seu navegador. Não há servidor: criar, renomear, remover, filtrar e as respostas do chat existem só naquela aba. A chamada por voz só pede o microfone depois que você a inicia.

"Entrar na sala ao vivo" pede o endereço do seu hub, guarda só no armazenamento local do navegador e leva você até lá. "Esquecer endereço" apaga.

`npm run build:demo` gera o site em `dist-demo/`; o workflow `Demo` publica no GitHub Pages a cada push na `main`. Em um fork, escolha "GitHub Actions" como origem do Pages e troque o domínio em `scripts/build-demo.mjs`.

## Começo rápido em uma máquina

Você precisa do **Node.js 20 ou mais recente**, em Linux ou macOS. O CLI `claude` só é necessário para criar agentes e mandar mensagens pela sala.

1. Baixe o código e suba.

   ```bash
   git clone https://github.com/samuelrms/punk-office.git
   cd punk-office
   npm ci
   npm start
   ```

2. A primeira subida mostra a chave de acesso no terminal, uma única vez. Para ler de novo:

   ```bash
   cat office.key
   ```

3. Abra http://localhost:4545 e digite a chave. O navegador lembra dela.

   ![Tela de entrada pedindo a chave de acesso](docs/screenshots/login.png)

4. Abra uma sessão do Claude Code em qualquer terminal. O personagem aparece em poucos segundos. Sessões paradas há mais de 3 horas não são mostradas (`WINDOW_HOURS`).

O servidor escuta só em `127.0.0.1` e mostra as sessões deste computador. A chamada por voz funciona nesse endereço.

Nesse modo, criar agentes e mandar mensagens vem **ligado**, para pastas dentro de `~/dev` (`AGENTS_ROOT`). Para um escritório somente de leitura:

```bash
ALLOW_RUN=0 npm start
```

Para atualizar: `git pull`, `npm ci` e reinicie.

## Várias máquinas em rede privada

```
  notebook ──┐
  desktop  ──┼──  rede privada  ──  hub (máquina sempre ligada, Docker)  ──  navegador, celular
  servidor ──┘
```

- **Hub**: serve a página e junta o que as máquinas enviam. Roda em Docker em um Linux que fica ligado. Não lê transcripts próprios.
- **Coletor**: um processo Node.js pequeno em cada máquina, **fora do Docker**, para enxergar o `~/.claude` e o CLI `claude`. A máquina do hub também precisa de um, se você roda o Claude Code nela.

É o coletor que abre a conexão com o hub, então suas máquinas não precisam abrir porta nenhuma.

Qualquer VPN ou rede privada serve: WireGuard, Tailscale, Headscale, ZeroTier, NetBird, OpenVPN ou a própria rede local. O punk-office não detecta nem chama nenhuma delas. O que importa é que toda máquina e navegador alcancem o endereço privado do hub, e que mais ninguém alcance.

Os exemplos usam um hub chamado `MEU-HUB`.

![Uma sala vista de perto, com etiquetas coloridas de máquina em cada personagem](docs/screenshots/machines.png)

### Passo 1. Coloque todos os aparelhos na rede

Instale a sua VPN no hub, em cada máquina e no celular, e coloque todos na mesma rede. Depois descubra o endereço do hub nessa rede. Ele é o valor de `BIND_IP` no próximo passo.

| Rede | Onde ver o endereço do hub, na máquina do hub |
| --- | --- |
| WireGuard | O `Address` da interface, por exemplo `ip -4 addr show wg0` |
| Tailscale ou Headscale | `tailscale ip -4` |
| ZeroTier | `sudo zerotier-cli listnetworks` |
| NetBird | `netbird status` |
| OpenVPN | O endereço da interface do túnel, por exemplo `ip -4 addr show tun0` |
| Rede local | `ip -4 addr`. Reserve o endereço no roteador para ele não mudar |

Os nomes das interfaces dependem da sua instalação. Antes de seguir, confira que cada máquina alcança esse endereço, por exemplo com `ping`, se a sua rede permitir.

Quem está fora da rede não abre o escritório. Para liberar alguém, adicione o aparelho à rede, lembrando que a pessoa terá [acesso total](#modelo-de-segurança). Em uma rede local, todo aparelho dela alcança o hub, o tráfego não é criptografado e a chave de acesso é a única proteção, então use só em rede de confiança.

### Passo 2. Suba o hub

Na máquina sempre ligada, com Docker e Docker Compose:

```bash
git clone https://github.com/samuelrms/punk-office.git
cd punk-office
cp .env.example .env
```

Edite o `.env`:

| Variável | Valor |
| --- | --- |
| `BIND_IP` | Endereço do hub na rede privada, visto no passo 1 |
| `ALLOWED_HOSTS` | **Todo** nome que você vai digitar para abrir o escritório, separados por vírgula, por exemplo `meu-hub:4545,x.x.x.x:4545,office.example.com` |
| `PORT` | `4545` por padrão |
| `OFFICE_KEY` | Vazio para gerar uma, ou a sua (8 a 256 caracteres, sem espaços) |

```bash
docker compose up -d --build
docker compose ps
docker compose exec hub cat /data/office.key
```

Abra `http://meu-hub:4545` e digite a chave. Se a sua rede não resolver o nome do hub, use o endereço dele, aqui e nos comandos abaixo. O escritório fica vazio até uma máquina entrar.

A porta é publicada em `BIND_IP` e no `127.0.0.1` do próprio hub, nunca em outras interfaces. Não coloque `0.0.0.0` em `BIND_IP`. O contêiner roda com usuário sem root e sistema de arquivos somente de leitura, reinicia sozinho enquanto você não o parar, tem healthcheck e guarda a chave, os nomes e os cargos em um volume.

### Passo 3. Coloque cada máquina no escritório

Em toda máquina que roda o Claude Code (Linux ou macOS, Node.js 20 ou mais novo), com o seu usuário, sem root:

```bash
curl -fsSL http://meu-hub:4545/entrar | bash
```

Use o mesmo endereço com que você abre o escritório. O comando pede a chave de acesso, baixa o coletor do hub para `~/punk-office`, instala como serviço (unidade de usuário do systemd no Linux, agente do launchd no macOS) e inicia. A máquina aparece na sala em segundos.

Não precisa definir mais nada:

| Valor | Padrão ao entrar |
| --- | --- |
| `MACHINE` | Nome curto do host da máquina, em maiúsculas (pego automaticamente) |
| `ALLOW_RUN` | `0`, somente leitura |
| `AGENTS_ROOT` | `~/dev` se existir, senão `~/Documentos` ou `~/Documents` |
| `WINDOW_HOURS` | `3` |
| `CLAUDE_BIN` | Localizado automaticamente |

As variáveis vão **antes do `bash`**, não antes do `curl`:

```bash
curl -fsSL http://meu-hub:4545/entrar | MACHINE=NITRO ALLOW_RUN=1 bash
curl -fsSL http://meu-hub:4545/entrar | OFFICE_KEY=sua-chave bash
curl -fsSL http://meu-hub:4545/entrar | AGENTS_ROOT="$HOME/code" bash
```

- `ALLOW_RUN=1` permite que a sala crie agentes e mande mensagens naquela máquina. **Leia o [modelo de segurança](#modelo-de-segurança) antes.**
- `MACHINE` precisa ser diferente em cada máquina. Duas com o mesmo nome se sobrescrevem.
- `OFFICE_KEY` evita a pergunta. O valor fica no histórico do shell.

No Linux, rode uma vez para o coletor continuar depois que você sair, o que importa em uma máquina acessada por SSH:

```bash
sudo loginctl enable-linger "$USER"
```

Se a própria máquina do hub roda o Claude Code, coloque-a também, usando `http://localhost:4545/entrar`.

**Atualize** uma máquina rodando o mesmo comando de novo. Ele mantém os valores da execução anterior, a menos que você passe outros. Para **remover**:

```bash
curl -fsSL http://meu-hub:4545/entrar | bash -s -- --remover
```

O comando executa o que o hub enviar, então use só com um hub seu, pela rede privada ou por HTTPS.

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}, "themeVariables": {"fontFamily": "Arial", "fontSize": "14px"}}}%%
flowchart TD
    A["curl hub/entrar<br/>direto no bash"] --> B{"Linux ou macOS,<br/>sem root,<br/>Node 20+?"}
    B -- não --> X["Para e diz<br/>o motivo"]
    B -- sim --> C["Lê variáveis<br/>e valores<br/>anteriores"]
    C --> D{"Hub aceita<br/>a chave de acesso?"}
    D -- "sem chave" --> E["Pergunta no<br/>terminal"]
    E --> D
    D -- não --> X
    D -- sim --> F["Baixa o coletor<br/>para ~/punk-office"]
    F --> G["Instala e inicia<br/>o serviço"]
    G --> H["Máquina aparece<br/>no escritório"]
```

### Instalação manual

O mesmo sem `curl | bash`. Clone o repositório na máquina. O coletor não tem dependências do npm, então não precisa de `npm ci`.

Teste primeiro em primeiro plano:

```bash
HUB=http://meu-hub:4545 MACHINE=NITRO OFFICE_KEY=sua-chave node collector.js
```

Depois instale o serviço:

```bash
HUB=http://meu-hub:4545 MACHINE=NITRO OFFICE_KEY=sua-chave ./deploy/linux/install.sh
HUB=http://meu-hub:4545 MACHINE=SEXTA-FEIRA OFFICE_KEY=sua-chave ./deploy/macos/install.sh
```

Acrescente `ALLOW_RUN=1` para a sala poder rodar agentes ali. Os instaladores leem `HUB`, `MACHINE`, `ALLOW_RUN`, `AGENTS_ROOT`, `CLAUDE_BIN`, `WINDOW_HOURS` e `OFFICE_KEY`. Eles **não** lembram dos valores anteriores: passe todos de novo ao reinstalar, ou depois de mover o repositório ou trocar a versão do Node. Para remover: `./deploy/linux/uninstall.sh` ou `./deploy/macos/uninstall.sh`.

### Atualizar e remover o hub

```bash
git pull
docker compose up -d --build
```

Depois rode o `/entrar` de novo em cada máquina. `docker compose down` para o hub e mantém os dados; `docker compose down -v` apaga também a chave, os nomes e os cargos.

Instalações antigas têm `TAILSCALE_IP` no `.env`. Ela continua sendo lida quando `BIND_IP` não está definida, então não há nada a mudar ao atualizar.

Depois de um reboot, o Docker pode subir antes de a VPN ter o endereço e falhar ao publicar a porta. Rode `docker compose up -d` de novo. Para evitar, faça o serviço do Docker iniciar depois do serviço da sua VPN (por exemplo `wg-quick@wg0`, `zerotier-one`, `netbird` ou `tailscaled`), ou defina o sysctl `net.ipv4.ip_nonlocal_bind=1`.

## HTTPS, chamada por voz e celular

O navegador só libera o microfone em HTTPS ou em `localhost`. Todo o resto do escritório funciona em HTTP puro dentro da rede privada. Escolha uma destas opções. Em qualquer uma, acrescente o nome que você abre ao `ALLOWED_HOSTS` e rode `docker compose up -d` de novo.

**Proxy reverso, em qualquer rede.** Rode no hub um proxy reverso com TLS que mantenha o cabeçalho `Host` original e envie `X-Forwarded-Proto: https`. O [Caddy](https://caddyserver.com) faz as duas coisas por padrão. Com um domínio seu, um registro DNS apontando um nome para o endereço privado do hub e o desafio DNS, você obtém um certificado aceito pelos navegadores sem abrir porta nenhuma para a internet. O Caddy precisa do [módulo do provedor DNS](https://github.com/caddy-dns) do seu serviço, que não vem na versão padrão. Um `Caddyfile` para o DNS da Cloudflare fica assim:

```
office.example.com {
	bind x.x.x.x
	tls {
		dns cloudflare {env.CF_API_TOKEN}
	}
	reverse_proxy 127.0.0.1:4545
}
```

Troque `x.x.x.x` pelo mesmo endereço do `BIND_IP`; sem o `bind`, o Caddy escuta em todas as interfaces. Depois defina `ALLOWED_HOSTS=meu-hub:4545,office.example.com` e abra `https://office.example.com`. Alguns roteadores e resolvedores de DNS recusam nomes públicos que apontam para endereços privados; se o nome não resolver, confira isso.

**Tailscale serve, se você usa Tailscale.** Ative o MagicDNS e os certificados HTTPS na tailnet e rode na máquina do hub:

```bash
tailscale serve --bg 4545
tailscale serve status
```

Acrescente o nome `ts.net` mostrado ali ao `ALLOWED_HOSTS`, reinicie e abra com `https://`. Se a porta 443 já estiver em uso, acrescente `--https=8443` e libere o nome **com** a porta. Continua visível só para a tailnet. **Não use `tailscale funnel`**, que publicaria o escritório na internet.

**Túnel SSH, sem certificado.** No computador que você está usando, rode `ssh -L 4545:localhost:4545 voce@hub` e abra http://localhost:4545.

## Usando o escritório

### Salas e personagens

Cada personagem é uma sessão ou um subagente. Subagentes têm etiqueta tracejada. O balão diz o que ele está fazendo, e quem está na recepção espera por você. A barra do topo conta os personagens por sala e "O que está acontecendo" registra as mudanças. Na lista da esquerda, os agentes ficam agrupados por máquina.

Abra a página já focada em uma sala com `?sala=`: `reading`, `coding`, `running`, `thinking`, `meeting`, `external`, `waiting`, `idle` ou `smoking`.

### Moradores e pets

Moradores são até quatro pessoas que estão sempre no escritório e, fora de serviço, não contam como agentes: tocam em uma banda no palco, visitam a Copa, a Recepção, a Sala de Reunião, a Biblioteca e o Fumódromo, e interagem com os pets e com os bonecos. Fora de serviço, não entram em contagens nem listas; de serviço, aparecem nelas com o próprio nome, mas não podem ser removidos nem renomeados pela sala. Sem o arquivo de configuração, não há moradores. Um morador extra com `"role": "wanderer"` não toca nada: ele perambula pelo escritório e pelo quintal fumando, seguido por uma cachorra pintada (id de pet `companion`). Até quatro convidados que andam pelo escritório podem ser criados com `"role": "helper"` (oferece ajuda e aparta briga de pet) ou `"role": "rebel"` (provoca o pessoal e corre pra assistir briga).

Copie `residents.example.json` para `residents.json` dentro do `DATA_DIR` do hub (por padrão, a pasta do projeto), ou para `config/residents.json` quando usar Docker Compose. Os dois caminhos são ignorados pelo git. Cada morador tem `name`, `partner`, `instrument` (`vocal`, `guitar`, `bass`, `drums`), `about`, `skin` (`light`, `tan`, `brown`, `dark`), `hairStyle` (`mohawk`, `spikes`, `twin`, `side`, `long`, `short`, `curly`, `wavy`, `coils`, `crop`), `hairColor` e `outfit` (`#rrggbb`), além das opções `glasses` e `tee` (camiseta lisa no lugar da jaqueta punk), `beard` (`goatee`, `full`) e `accent` (`#rrggbb`, cor dos detalhes neon). O objeto `pets` renomeia os animais pelo id: `cockatiel1`, `cockatiel2`, `tricolor`, `black`, `orange`, `blacktan`, `golden`, `malinois`, `cow`, `goat`, `companion` (só com o wanderer), cada um com `name` e `about`. Recarregue a página depois de editar.

Moradores, o wanderer e os convidados também recebem tarefas. Clique em um deles para abrir o painel, escolha máquina, pasta e modelo e escreva o que quer. De serviço, o morador sai da rotina e aparece no escritório como um único personagem trabalhando, com o nome dele; quando termina, espera na Recepção até você abrir o chat. Cada morador guarda a própria memória entre máquinas, que você vê, edita e apaga no painel. Sem hub (a demo pública), o clique mostra só a ficha.

O arquivo só é enviado a navegadores que passam pela chave de acesso; com `OFFICE_AUTH=off`, quem alcançar o hub consegue lê-lo.

### Fumódromo

Uma sessão encerrada descansa primeiro na copa. Depois de 5 minutos parada, vai para o Fumódromo. "Remover todos os fumantes", na lista, limpa todos de uma vez.

### Painel do agente, nome e cargo

Clique no personagem, no nome ou na lista. O painel mostra máquina, cargo, projeto, modelo, situação, chefe e últimas ações. Abra "Editar nome e cargo", mude "Nome" ou "Cargo" e toque em "Salvar". Campo vazio volta ao original.

![Painel lateral de um agente com máquina, cargo, projeto, últimas ações e formulário de nome](docs/screenshots/agent-panel.png)

### Filtros

"Filtrar agentes", acima da lista, reduz o escritório por máquina (dá para marcar várias), por situação ("Trabalhando", "Esperando você", "Parado / fumando") e por busca em nome, cargo e projeto. Uma faixa no topo avisa que há filtro; "Limpar" o remove. A escolha de máquinas é lembrada e vai para o endereço (`?maquina=NITRO`), então dá para salvar nos favoritos.

![Escritório filtrado em duas máquinas, com a faixa de filtro no topo](docs/screenshots/filters.png)

### Chat

Toque em "Abrir chat" no painel do agente.

![Janela de chat com títulos, diagrama, tabela e código](docs/screenshots/chat.png)

O chat mostra o texto da conversa: o que foi pedido e o que o agente respondeu, até as últimas 50 mensagens encontradas nos últimos 12 MB do transcript, cada uma cortada em 20 mil caracteres e a conversa toda em 200 mil. Chamadas de ferramentas e seus resultados não entram. As respostas aparecem enquanto são escritas. `Enter` envia, `Shift+Enter` quebra a linha, "Ampliar" alarga a janela.

O que acontece ao enviar depende do agente:

| Agente | Comportamento |
| --- | --- |
| Sessão que você abriu no terminal | É criada uma **cópia** com o mesmo contexto, com o nome da original mais "(chat)". A sessão do terminal não muda e a conversa segue com a cópia |
| Agente criado pela sala, ou cópia feita por ela | Continua a própria conversa |
| Subagente | Somente leitura |

A cópia tem conversa própria, mas trabalha na **mesma pasta**, então pode mexer nos mesmos arquivos. Para enviar, a máquina do agente precisa de `ALLOW_RUN` e a pasta da sessão precisa ser o `AGENTS_ROOT` dela ou estar dentro dele; sem isso o chat é somente leitura. Enquanto o agente responde, espere ou use "Parar agente" no painel dele.

### Diagramas e imagens

As respostas são exibidas em Markdown: títulos, listas, tabelas, links, código com botão de copiar e diagramas Mermaid. Clique em um diagrama ou imagem para ampliar. Se um diagrama não puder ser desenhado, aparece o código. HTML do texto não é interpretado e imagens remotas aparecem como link.

Aparecem miniaturas das imagens anexadas à conversa, das capturas devolvidas por ferramentas e dos arquivos PNG, JPEG, GIF ou WebP que o agente citar, quando o arquivo está dentro do `AGENTS_ROOT` ou da pasta da sessão. Até 5 MB cada, lidas da máquina do agente sob demanda, mesmo com `ALLOW_RUN=0`. Arquivos SVG não são exibidos.

### Modelos

O seletor "Modelo" (Opus, Sonnet, Haiku, Fable) vale a partir da próxima mensagem daquele agente, inclusive nas chamadas, e fica salvo no hub. "Manter o atual" não passa nenhum modelo ao CLI. Quais modelos você pode usar depende da sua conta do Claude Code.

### Chamada por voz

No chat, toque em "Ligar". Na primeira vez, a página explica para onde vai o áudio e pede confirmação.

![Chamada por voz em andamento, mostrando o texto reconhecido](docs/screenshots/call.png)

- O texto reconhecido aparece enquanto você fala e é **enviado sem confirmação** depois de um silêncio (1,8 s por padrão), ou quando você toca em "Enviar".
- Há o modo de microfone "Segurar para falar".
- A resposta é lida frase a frase enquanto chega. A leitura para por volta de 900 caracteres; código, tabelas e diagramas não são lidos.
- "Silenciar", "Pular fala" e "Desligar" fazem o que o nome diz.
- Em "Voz" você escolhe voz, velocidade, tom e tempo de silêncio, com opção de valer só para aquele agente. Fica salvo no navegador.

Precisa de um navegador com reconhecimento e síntese de voz (Chrome, Edge, Safari) e de um [contexto seguro](#https-chamada-por-voz-e-celular). A chamada ouve e fala em português do Brasil.

**Privacidade:** o reconhecimento de fala é feito pelo serviço do fabricante do navegador. No Chrome, o áudio do microfone é enviado ao Google para transcrição. Outros navegadores podem usar a nuvem do próprio fabricante.

### Criar agentes

"+ Novo agente" pede nome, cargo, máquina, pasta do projeto (as que estão diretamente sob o `AGENTS_ROOT` da máquina), modelo e tarefa. Só dá para escolher máquinas com `ALLOW_RUN`.

![Formulário de novo agente, com máquina, pasta, modelo e tarefa](docs/screenshots/new-agent.png)

A máquina escolhida executa o CLI `claude` em modo não interativo, com `--permission-mode auto` e `--permission-prompts none`. O cargo vai no prompt de sistema e a tarefa pela entrada padrão. O processo continua aberto depois da resposta (10 minutos parado, no máximo 4 parados por máquina), o que deixa as próximas mensagens mais rápidas. Cada máquina roda até 4 agentes ao mesmo tempo, contando as respostas do chat, sem limite de tempo. "Parar agente" interrompe, e o painel mostra a resposta final ou o erro.

### Remover agentes

"Remover" no painel, o "×" na lista e "Remover todos os fumantes" escondem agentes da sala, depois de uma confirmação. Nenhuma conversa é apagada nem alterada, e o agente volta se o transcript tiver atividade nova. Um agente rodando pela sala é parado antes; remover uma sessão leva junto os subagentes parados. Uma sessão aberta no seu terminal continua rodando.

## No celular

Em telas de até 760 px de largura, ou em telas de toque baixas na horizontal, o escritório muda de layout:

- A lista vira uma gaveta embaixo. Arraste a barra para cima ou para baixo, ou use "Mapa" e "Lista".
- Um dedo move a vista, dois dedos aproximam e giram, "⌂" volta à vista inicial.
- Painel, chat, chamada e formulário de novo agente ocupam a tela toda.
- O registro de atividades e a ajuda de controles ficam escondidos, e as sombras são desligadas.

Abra pelo [endereço HTTPS](#https-chamada-por-voz-e-celular) para usar a voz. O celular precisa estar na rede privada.

<p>
  <img src="docs/screenshots/phone-office.png" alt="O escritório no celular, com a lista de agentes em uma gaveta" width="320">
  <img src="docs/screenshots/phone-chat.png" alt="O chat no celular" width="320">
</p>

## Controles

| Ação | Mouse e teclado | Toque |
| --- | --- | --- |
| Detalhes do agente | Clique no personagem, no nome ou na lista | Toque |
| Girar | Arrastar | Dois dedos |
| Mover | Botão direito e arrastar | Um dedo |
| Zoom | Scroll | Pinça |
| Fechar o painel | `Esc` | "Fechar" |
| Vista inicial | `H` ou "Vista inicial" | "⌂" |
| Novo agente | "+ Novo agente", canto inferior direito | "+ Novo agente", canto superior direito |

## Configuração

Hub e máquina única (`server.js`):

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Endereço de escuta. `0.0.0.0` dentro do contêiner |
| `PORT` | `4545` | Porta |
| `ALLOWED_HOSTS` | vazio | Valores de `Host` aceitos além dos locais, separados por vírgula. `localhost` e `127.0.0.1` são sempre aceitos |
| `DATA_DIR` | pasta do projeto | Onde ficam `office.key`, `overrides.json` (nomes, cargos, modelos) e `removed.json`. `/data` no Docker |
| `RESIDENTS_FILE` | `DATA_DIR/residents.json` | Moradores e nomes dos pets. O Compose define `/config/residents.json`, montado de `./config` |
| `EMBEDDED` | ligado | `0` faz o servidor não ler as sessões do próprio computador. `0` no Docker |
| `ALLOW_RUN` | ligado | Sessões do computador do servidor: `0` desliga a criação de agentes e o envio de mensagens |
| `OFFICE_KEY` | gerada | Chave de acesso. Tem prioridade sobre `DATA_DIR/office.key` |
| `OFFICE_AUTH` | ligada | `off` desliga a chave de acesso |
| `BIND_IP` | exigida pelo Compose | Endereço privado em que a porta do hub é publicada. O nome antigo `TAILSCALE_IP` é aceito quando ela não está definida |

Coletor (`collector.js`):

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `HUB` | obrigatória | Endereço do hub, por exemplo `http://meu-hub:4545` |
| `OFFICE_KEY` | vazio | Chave de acesso do hub |
| `MACHINE` | nome do host | Etiqueta mostrada no escritório |
| `ALLOW_RUN` | `0` | `1` permite que o hub crie agentes e mande mensagens nesta máquina |

Nos dois, para as sessões lidas e os agentes rodados naquela máquina:

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `AGENTS_ROOT` | `~/dev` | Agentes só começam em pastas dentro dela |
| `CLAUDE_BIN` | `claude` | Caminho do CLI |
| `WINDOW_HOURS` | `3` | Por quanto tempo uma sessão parada fica na sala |
| `WARM_MINUTES` | `10` | Por quanto tempo o processo de uma conversa fica aberto sem uso. Os instaladores de serviço não gravam essa variável |

## Modelo de segurança

**O punk-office tem uma única chave de acesso compartilhada e não tem usuários.** Quem tem a chave tem acesso às suas máquinas.

A chave vem **ligada por padrão**. Na primeira subida o hub gera uma, mostra uma única vez e guarda em `DATA_DIR/office.key`, legível só pelo usuário dele. O navegador a pede em uma tela de entrada e guarda um cookie; os coletores a enviam em um cabeçalho. Depois de 20 tentativas erradas, o endereço é recusado por até 5 minutos.

```bash
cat office.key
docker compose exec hub cat /data/office.key
```

Para trocar, apague o arquivo (ou mude `OFFICE_KEY`), reinicie o hub e passe a nova chave a cada navegador e máquina.

Com a chave, alguém pode:

- Ver todos os agentes, renomeá-los e **ler o texto das conversas**, de todas as máquinas, inclusive as com `ALLOW_RUN=0`. Conversas costumam ter código, caminhos e segredos.
- Em toda máquina com `ALLOW_RUN=1`, **rodar comandos com o seu usuário**, criando um agente ou mandando mensagem.
- Registrar uma máquina falsa, ou se passar por uma sua e receber as tarefas destinadas a ela.

**Desligar a chave** (`OFFICE_AUTH=off`) entrega tudo isso a qualquer coisa que alcance o hub: todo aparelho da rede privada e todo usuário ou programa da máquina do hub. Em máquina única, toda conta local. Só faça se for isso mesmo que você quer.

Além disso:

- Em HTTP puro a chave trafega sem criptografia, a não ser que uma VPN carregue o tráfego.
- Quem controla o hub, ou o endereço em `HUB`, pode ler conversas dos seus coletores e rodar agentes onde há `ALLOW_RUN=1`.
- `AGENTS_ROOT` limita onde o agente começa, não o que ele alcança. Isto não é um sandbox.
- Nunca exponha o escritório para a internet: nada de Funnel, proxy público, redirecionamento no roteador ou `0.0.0.0` no host.
- Mantenha `ALLOW_RUN=0` onde não precisar e limite quem alcança o hub com as regras de acesso da sua rede ou do firewall.

O modelo de ameaças completo está no [SECURITY.md](SECURITY.md) (em inglês).

**Atualizando de uma versão sem chave:** atualize o hub, leia a chave, rode o `/entrar` de novo em cada máquina e digite a chave uma vez em cada navegador. Coletores que não a enviam são recusados.

## Como funciona

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}, "themeVariables": {"fontFamily": "Arial", "fontSize": "14px"}}}%%
flowchart TD
    A[("~/.claude/projects<br/>transcripts de<br/>cada máquina")] --> B["Coletor varre<br/>a cada 1,5 s"]
    B --> C{"Alterado dentro<br/>da janela?"}
    C -- não --> X["Fora da sala"]
    C -- sim --> D["Lê o fim e<br/>deduz a atividade"]
    D -. linha inválida .-> Y["Linha ignorada"]
    D --> E["POST /api/collect<br/>com a chave,<br/>pela rede privada"]
    E -. hub inacessível<br/>ou chave recusada .-> Z["Coletor tenta de novo"]
    E --> F["Hub junta<br/>máquinas, nomes<br/>e cargos"]
    F -. 15 s sem sinal .-> G["Máquina sai<br/>da sala"]
    F --> I{"Navegador entrou<br/>com a chave?"}
    I -- não --> M["Tela de entrada"]
    M --> I
    I -- sim --> H["Cada atividade<br/>tem uma sala"]
    H --> J["Painel, chat ou<br/>chamada por voz"]
    J --> K{"Host, origem, token<br/>e corpo válidos?"}
    K -- não --> L["Recusado"]
    K -- sim --> O["Comando espera<br/>o coletor"]
    O -. sem resposta a tempo .-> P["Erro na tela"]
    O -- ler conversa --> T["Coletor devolve<br/>texto e imagens"]
    T --> J
    O -- criar ou mandar mensagem --> Q{"ALLOW_RUN ligado,<br/>pasta permitida,<br/>vaga livre?"}
    Q -- não --> P
    Q -- sim --> R{"Sessão de terminal?"}
    R -- sim --> S["CLI claude<br/>em uma cópia"]
    R -- não --> U["CLI claude:<br/>nova ou retomada"]
    S --> W["Texto parcial vai para<br/>o hub e o navegador"]
    U --> W
    W --> J
    S --> A
    U --> A
```

Em máquina única, o coletor roda dentro do servidor, sem requisição de rede entre os dois. Mais detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (em inglês).

## Solução de problemas

**O nome do hub não resolve.** Os nomes dependem da sua rede: um recurso de DNS da VPN (como o MagicDNS do Tailscale), um registro DNS seu ou uma entrada no arquivo `hosts`. Enquanto isso, o endereço do hub funciona em HTTP, se estiver no `ALLOWED_HOSTS`.

**A página fica só conectando e não abre.** Aquele aparelho não está na rede privada, está com a VPN desligada ou uma regra de acesso ou firewall o bloqueia. Não há comando no escritório que resolva: coloque o aparelho na rede.

**Página em branco ou `403`.** O nome na barra de endereço não está no `ALLOWED_HOSTS`. Acrescente exatamente como foi digitado (com a porta, quando não for 80 nem 443) e rode `docker compose up -d`.

**A chamada diz que exige conexão segura, ou o microfone nunca é pedido.** Você está em HTTP puro. Veja [HTTPS](#https-chamada-por-voz-e-celular). Se já é HTTPS, libere o microfone nas configurações do site.

**O coletor é recusado sem a chave.** O log mostra `Chave de acesso ausente ou incorreta`. Rode o `/entrar` de novo, ou o instalador com `OFFICE_KEY=...`. Depois de muitas tentativas erradas, espere 5 minutos.

**Onde ficam os logs do coletor?**

```bash
journalctl --user -u punk-office-collector -f
tail -f ~/Library/Logs/punk-office-collector.log
```

**`the systemd user session is not reachable`.** Você está em um shell obtido com `su` ou `sudo`. Entre direto, ou por SSH, com o seu usuário.

**A máquina Linux some da sala quando você sai.** Ative o linger: `sudo loginctl enable-linger "$USER"`.

**`~/punk-office already exists and was not created by this command`.** Já existe uma pasta com esse nome, por exemplo um clone. Mova a pasta ou use a [instalação manual](#instalação-manual).

**`Node.js 20 or newer is required`.** Instale ou atualize o Node. Com nvm, rode o comando em um shell interativo. Depois de trocar a versão do Node, rode o `/entrar` de novo.

**Uma máquina ou sessão não aparece.** A sessão está parada há mais que `WINDOW_HOURS`; ou duas máquinas usam o mesmo `MACHINE`; ou o coletor está parado.

**O chat está somente leitura.** O agente é um subagente, a máquina dele está com `ALLOW_RUN=0` ou a pasta da sessão está fora do `AGENTS_ROOT`. O chat diz qual é o caso.

**Não dá para criar agente.** O `claude` precisa estar instalado e autenticado para aquele usuário. Defina `CLAUDE_BIN` se o serviço não o encontrar. Serviços não carregam o perfil do seu shell.

**Esqueci a chave.** Leia o `office.key`, ou apague-o e reinicie o hub para gerar outra.

## Limites

- O formato dos transcripts não é documentado. Qualquer versão do Claude Code pode quebrar estados, o chat ou sumir com personagens. Não use a sala como log de auditoria nem para confirmar que um agente parou.
- Um pedido de permissão na tela não aparece no transcript: o personagem fica na sala daquela ferramenta. Não dá para aprovar pela sala.
- O chat nunca digita dentro de uma sessão de terminal já aberta.
- Só o final de cada transcript é lido, e uma sessão muda há 30 minutos conta como parada, mesmo com ação pendente.
- Os horários vêm do relógio de cada máquina. Relógios fora de sincronia mudam o momento em que o personagem vai fumar.
- As respostas dos agentes criados ficam em memória. Um coletor encerrado normalmente manda os agentes dele pararem; se for morto à força, eles continuam rodando.
- Agentes criados por um serviço recebem o ambiente do serviço, não o do seu shell.
- A voz depende do navegador e do serviço de transcrição dele, que pode entender errado uma instrução. Interface e voz existem só em português do Brasil.
- O Windows não foi testado; parar agentes depende de grupos de processos POSIX.

## Contribuição e licença

Relatos de bug e pull requests são bem-vindos: veja o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md), o [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) e o [Código de Conduta](CODE_OF_CONDUCT.md). Problemas de segurança são relatados em particular, como descreve o [SECURITY.md](SECURITY.md).

[MIT](LICENSE), por Samuel Ramos (samuelrmsdev@gmail.com). Sem afiliação, endosso ou patrocínio da Anthropic.
