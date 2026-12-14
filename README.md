<p align="center"><img src="build/icon-512.png" width="112" alt="Jarvis"></p>

<h1 align="center">Jarvis</h1>

<p align="center">Uma ilha dinâmica, no estilo do iPhone, no topo da tela do Windows e do Linux.</p>

O Jarvis fica sempre por cima de todos os apps. Recolhido, mostra a hora, o clima, a bateria, o Bluetooth, a música tocando ou a ligação em andamento. Passe o mouse ou clique para abrir o painel. **Segure e arraste a ilha para os lados** se ela estiver na frente de algo; dois cliques a trazem de volta para o centro.

## Instalar

Baixe a versão mais recente em **[Releases](https://github.com/Eduardo-Alvs/Jarvis/releases/latest)**.

### Windows 10 e 11 (64 bits ou ARM)

| Seu Windows | Arquivo |
|---|---|
| 64 bits (a maioria) | `Jarvis-Setup-x.y.z-x64.exe` |
| ARM (Surface Pro X, Snapdragon) | `Jarvis-Setup-x.y.z-arm64.exe` |
| Sem instalar | `Jarvis-x.y.z-portatil.exe` |

O Windows de 32 bits não é suportado: o Electron, base do Jarvis, deixou de ter versão 32 bits.

O instalador cria atalhos na área de trabalho e no menu Iniciar. O Jarvis abre como administrador (o Windows pergunta uma vez por abertura), porque precisa disso para TPM, Secure Boot e BitLocker na aba "Sobre este PC". Se aparecer "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo** (o app não tem assinatura paga da Microsoft).

### Linux (Ubuntu, Debian, Mint, Fedora, Arch e outros)

- **Ubuntu, Debian, Mint, Pop!_OS:** baixe o `.deb` e instale com `sudo apt install ./Jarvis-x.y.z-amd64.deb` (ou `arm64`).
- **Qualquer distribuição:** baixe o `.AppImage`, dê permissão de execução (`chmod +x Jarvis-*.AppImage`) e abra.

Para todos os recursos, instale também (o `.deb` já sugere):

```
sudo apt install playerctl bluez pulseaudio-utils network-manager pciutils xdotool
```

`playerctl` mostra e controla a música, `bluez` faz o Bluetooth, `pactl` controla o volume, `nmcli` mostra o Wi-Fi e `xdotool` controla o Teams fora do Jarvis. Sem eles o Jarvis abre normalmente, só sem aquele recurso. A ilha transparente precisa de um ambiente com compositor (GNOME, KDE, Cinnamon, XFCE com compositor ligado). No Wayland, "ficar por cima de tudo" depende do ambiente; no X11 funciona sempre.

## Desenvolver

```
npm install
npm start           # abre o Jarvis a partir do código
npm run dist:win    # instaladores do Windows em dist/
npm run dist:linux  # AppImage e .deb em dist/ (rode no Linux)
```

Para publicar uma versão: `git tag v1.0.1 && git push origin v1.0.1`. O GitHub Actions gera os instaladores do Windows e do Linux e cria o Release sozinho.

No Windows, "Iniciar com o Windows" (em Ajustes) cria uma tarefa agendada como administrador, para o aviso não aparecer a cada login. No Linux, cria `~/.config/autostart/jarvis.desktop`.

> **Windows, como administrador o arrastar e soltar de arquivos não funciona.** O Windows bloqueia arrastar do Explorer para um programa aberto como administrador. Use **Importar atalhos** ou **Escolher arquivo** na aba Apps.

| Atalho | Ação |
|---|---|
| `Ctrl+Alt+J` | abre/fecha o painel |
| `Ctrl+Alt+Espaço` | fala um comando (aperte de novo para cancelar) |
| `Esc` | recolhe |
| segurar e arrastar | move a ilha para os lados |
| dois cliques | volta a ilha para o centro |
| botão ⎯ no painel (ou menu da bandeja) | minimiza para uma bolinha no canto; arraste a bolinha para onde quiser, ela gruda na borda |

## O que tem

- **Música:** lê o que está tocando no Windows (Spotify, YouTube no navegador etc.) com capa, progresso e botões de tocar, pausar, próxima e anterior. **Busca enquanto você digita:** escreva o nome de uma música ou artista e escolha na lista (com capa, álbum e duração). O padrão é o YouTube Music, que não precisa de conta. O Spotify também funciona depois de conectar sua conta uma vez (o passo a passo aparece no próprio Jarvis); com Premium a música começa a tocar sozinha, na conta gratuita ela abre no app.
- **Modo bolinha:** o padrão é a barra no topo, mas quem preferir pode minimizar o Jarvis para uma bolinha discreta no canto da tela. Ela mostra a capa da música que está tocando, um ponto verde durante ligações e um ponto azul quando chega notificação. Clique para abrir o painel; o mesmo botão volta para a barra.
- **Chats dentro da ilha:** WhatsApp Web e Teams abrem na aba Chats, sem janela separada. O QR de login do WhatsApp aparece ali mesmo. As mensagens novas chegam como balão na ilha, com um campo para **responder sem abrir nada**. Para responder pelo balão, conecte o WhatsApp do Jarvis uma vez (QR na aba Chats); enquanto não estiver conectado, clicar na notificação abre o WhatsApp do PC.
- **Ligações do Teams:** durante uma reunião, a ilha vira o balão da chamada: tempo, microfone, câmera, compartilhar tela e desligar. Funciona com o Teams dentro do Jarvis (arraste o link da reunião para a ilha) e, por atalhos de teclado, com o Teams aberto no navegador ou no app.
- **Celular pelo QR:** na aba Notificações, leia o QR com a câmera do celular (mesmo Wi-Fi). A página que abre é um controle remoto: música, volume, chamada, comandos, envio de textos, links e arquivos para o PC, bloquear o PC, e o passo a passo para as notificações do celular chegarem na ilha (Vincular ao Celular do Windows ou ntfy).
- **Notificações do sistema:** no Windows, WhatsApp, Teams e o Vincular ao Celular aparecem na ilha com o logo do app. No Linux, qualquer notificação do desktop (incluindo KDE Connect/GSConnect, que trazem as do celular).
- **Clima:** pelo Open-Meteo, sem chave. A cidade é detectada pelo IP ou definida em Ajustes.
- **Bluetooth:** lista os aparelhos pareados, conecta e desconecta fones e caixas de som, e liga ou desliga o Bluetooth.
- **Bateria:** porcentagem e se está carregando, com aviso em 15%.
- **Sobre este PC:** a ficha completa da máquina: modelo, número de série, Windows e build, processador, memória (pente a pente), vídeo e telas, discos e espaço, rede (Wi-Fi, IPs, MAC, DNS, IP público), saúde da bateria, placa-mãe e BIOS, segurança (TPM, Secure Boot, BitLocker e antivírus, que precisam de administrador) e os processos que mais usam memória. CPU e RAM aparecem ao vivo, com avisos automáticos (ex.: bateria gasta, disco quase cheio). Clique num valor para copiar, ou use "Copiar tudo" e "Salvar relatório", que gera uma página HTML.
- **Balão de música:** passe o mouse na ilha com música tocando para ver o player no estilo da tela de bloqueio do iPhone, com a capa desfocada no fundo.
- **Bot de IA:** já vem funcionando sem conta (limitado a 1 resposta a cada 45 segundos). Para conversar à vontade, clique no nome do bot e em **Entrar**: no OpenRouter (Muse da Meta, GLM, Gemma) o login é automático com Google, GitHub ou e-mail; no Groq e no Gemini, entre, crie a chave e clique em Copiar, e o Jarvis pega a chave sozinho. Também funciona com Grok (xAI), OpenAI, Ollama (local) ou qualquer API compatível com a da OpenAI.
- **Pesquisa com resumo:** busca no DuckDuckGo (ou na Wikipédia, se o DuckDuckGo falhar), lê as 3 primeiras páginas e a IA resume com as fontes citadas.
- **Apps (como o Elo):** **Importar atalhos** lista os atalhos da área de trabalho e do menu Iniciar, com o ícone real de cada app; marque e adicione. Também dá para usar **Escolher arquivo**, ou arrastar qualquer `.exe`, atalho, pasta, arquivo ou link para a ilha (o arrastar só funciona quando o Jarvis não está como administrador). Soltar um arquivo em cima de um app abre o arquivo com ele. Clique direito remove.
- **Voz:** fale "abre o Elo", "toca Legião Urbana", "pausa", "próxima", "conecta o AirPods", "vai chover hoje?", "pesquisa preço do dólar", "manda pro celular: comprar pão", ou qualquer pergunta. A resposta também é falada. O modo "sempre ouvindo" reage quando você diz "Jarvis, …".

## Chaves grátis

A IA e a voz precisam de **uma chave Groq** (grátis em https://console.groq.com/keys). Ela serve para o bot, para os resumos e para a transcrição da voz (Whisper). Cole a chave em **Ajustes → Chaves de API**. As chaves ficam guardadas criptografadas pelo Windows (DPAPI).

## Limitações

- **Conectar Bluetooth:** o atalho rápido funciona com áudio (fones e caixas). Se o aparelho recusar, o Jarvis abre o painel "Conectar" do Windows.
- **Desconectar Bluetooth:** desconectar pelo Jarvis desliga o serviço de áudio do aparelho. Para ele voltar a reconectar sozinho, use "Conectar" de novo no Jarvis.
- **iPhone:** o iOS não deixa outros apps repassarem notificações, então use o "Vincular ao Celular" do Windows.
- **Linux:** a aba "Sobre este PC" mostra menos detalhes que no Windows (sem pentes de memória e antivírus). As chaves de API ficam criptografadas pelo chaveiro do sistema (GNOME Keyring/KWallet); sem chaveiro, ficam só no arquivo de configuração do usuário.
- **Resposta rápida e controle de chamada:** dependem da página do WhatsApp Web e do Teams. Se a Microsoft ou a Meta mudarem a página, pode parar de funcionar até ajustar.
- **Celular pelo QR:** o Windows pode perguntar se libera o Jarvis no firewall na primeira vez; responda "Permitir".
- **Spotify:** a busca exige que cada pessoa crie um app grátis no painel de desenvolvedor do Spotify (é o Client ID pedido no Jarvis). Controlar a reprodução direto só funciona com Premium.
- **YouTube Music:** a música abre no navegador padrão.
- **Modo "sempre ouvindo":** cada frase detectada é enviada para transcrição, o que gasta a cota grátis da Groq mais rápido.

## Licença

MIT
