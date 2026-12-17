<p align="center"><img src="build/icon-512.png" width="104" alt="Jarvis"></p>

<h1 align="center">Jarvis</h1>

<p align="center">Uma ilha dinâmica, no estilo do iPhone, no topo da tela do Windows e do Linux.<br>
Navegador, chats, e-mails, agenda, música, VPN, notas, IA e comandos de voz, sempre à mão e sem atrapalhar.</p>

<p align="center">
  <a href="https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-Setup-x64.exe"><img src="https://img.shields.io/badge/Baixar_para_Windows-10_e_11-a9c7ff?style=for-the-badge&logo=windows11&logoColor=a9c7ff&labelColor=151518" alt="Baixar para Windows"></a>
  &nbsp;
  <a href="https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-amd64.deb"><img src="https://img.shields.io/badge/Baixar_para_Linux-.deb-b8e0c4?style=for-the-badge&logo=linux&logoColor=b8e0c4&labelColor=151518" alt="Baixar para Linux (.deb)"></a>
  &nbsp;
  <a href="https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-x86_64.AppImage"><img src="https://img.shields.io/badge/Linux-AppImage-f3d3a6?style=for-the-badge&logo=linux&logoColor=f3d3a6&labelColor=151518" alt="Baixar para Linux (AppImage)"></a>
</p>

<p align="center">
  <a href="https://github.com/Eduardo-Alvs/Jarvis/releases/latest"><img src="https://img.shields.io/github/v/release/Eduardo-Alvs/Jarvis?style=flat-square&label=versão&color=a9c7ff&labelColor=151518" alt="Versão"></a>
  <a href="https://github.com/Eduardo-Alvs/Jarvis/releases"><img src="https://img.shields.io/github/downloads/Eduardo-Alvs/Jarvis/total?style=flat-square&label=downloads&color=b8e0c4&labelColor=151518" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/licença-MIT-f3d3a6?style=flat-square&labelColor=151518" alt="Licença MIT">
</p>

<p align="center"><img src="docs/hero.png" alt="O painel do Jarvis aberto no topo da tela"></p>

## Como funciona

O Jarvis fica sempre por cima de todos os apps, numa barrinha no topo da tela. Ela muda conforme o que está acontecendo: mostra a música, abre um balão quando chega mensagem, vira o controle da ligação durante uma reunião. Passe o mouse ou clique para abrir o painel completo.

<p align="center"><img src="docs/como-funciona.webp" width="820" alt="Animação: barra recolhida, player de música, resposta rápida, ligação, painel e modo bolinha"></p>

- **Está na frente de algo?** Segure e arraste a ilha para os lados. Dois cliques a trazem de volta para o centro.
- **Quer que fique aberto?** O alfinete fixa o painel, e o botão ao lado maximiza.
- **Quer ainda mais discreto?** Dá para virar uma bolinha no canto da tela ou esconder de vez (volta pelo ícone da bandeja ou com `Ctrl+Alt+J`).

## O que dá para fazer

<table>
<tr>
<td width="50%" valign="top">

### Música
Toca dentro do Jarvis, sem abrir o navegador. Também mostra o que toca em outros apps e sites, com o ícone do serviço, capa, progresso e controles. Passe o mouse para ver o player no estilo da tela de bloqueio do iPhone.

<img src="docs/player.png" alt="Player de música">

</td>
<td width="50%" valign="top">

### Responder sem abrir nada
As mensagens do WhatsApp e do Teams chegam como um balão na ilha, com um campo para responder ali mesmo.

<img src="docs/resposta.png" alt="Resposta rápida a uma mensagem">

### Navegador
Abas de verdade dentro do painel. Em cada aba você escolhe como navegar: **Chrome**, **Edge**, **Firefox**, **DuckDuckGo** (privado) ou **Tor**. Arraste links, documentos e pastas de projeto para abrir ali mesmo. Fixe as abas que você usa sempre (clique direito na aba ou no alfinete da barra): elas ficam no começo e voltam quando o Jarvis abre. Arraste as abas para mudar a ordem. As páginas se ajustam ao tamanho do painel, e o zoom (Ctrl +, Ctrl − ou Ctrl com a roda do mouse) fica guardado por site.

### Espaço de trabalho e acesso remoto
Com o alfinete do topo, o painel fica aberto como uma janela comum: os outros programas podem ficar por cima dele. Arraste pelo topo para levá-lo para os lados; clique duplo maximiza. O botão **Conectar** pede o ID e abre **AnyDesk**, **TeamViewer**, **RustDesk** ou **Área de Trabalho Remota** já naquele computador, com a lista dos últimos. Senhas não passam pelo Jarvis.

### Ligações do Teams e do WhatsApp
Quando alguém liga, a ilha mostra **Atender** e **Recusar**. Durante a chamada, ela vira o controle: microfone, câmera, compartilhar tela e desligar. Com o painel aberto, os mesmos botões ficam numa barra no topo.

<img src="docs/ligacao.png" alt="Controle de ligação do Teams">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Busca de músicas
Escreva o nome de uma música ou artista e escolha na lista. YouTube Music sem conta, ou a busca do Spotify com a sua conta.

<img src="docs/musica.png" alt="Busca de músicas">

</td>
<td width="50%" valign="top">

### IA grátis
Já vem funcionando, sem conta. Para conversar à vontade, clique em **Entrar**: no OpenRouter (Muse, GLM, Gemma) o login é automático; no Groq e no Gemini, basta copiar a chave.

<img src="docs/bots.png" alt="Escolha do bot de IA">

</td>
</tr>
<tr>
<td colspan="2" valign="top">

### Clima
Agora, próximas horas e a semana, pelo Open-Meteo, sem cadastro. A cidade vem da sua conexão ou dos Ajustes.

<img src="docs/clima.png" alt="Previsão do tempo">

</td>
</tr>
</table>

E mais:

- **Contas:** vários WhatsApps (cada um com o nome do atendente, se quiser), Teams, Telegram, Discord e outros (arraste para mudar a ordem), além de Outlook Web, Gmail e e-mail da empresa, tudo na ilha.
- **Agenda:** Google, Outlook e qualquer calendário com link iCal, com o próximo compromisso na tela inicial.
- **IAs:** Claude, ChatGPT, Gemini e outras, com a sua conta, além do bot do próprio Jarvis.
- **Bolsa e carteira:** índices, ações, dólar e cripto; vendas da Cakto, Kiwify, Asaas e Stripe com chave de leitura.
- **Notas:** Google Keep, NotebookLM e os **notebooks** do Jarvis: junte documentos, pastas, links e textos e pergunte sobre eles, com as fontes citadas.
- **VPN:** importe os perfis OpenVPN dos seus clientes e conecte com um clique, ou oculte seu IP por um servidor público do VPN Gate.
- **Controle de áudio:** o volume de cada site e programa que está tocando.
- **Celular pelo QR:** leia o QR da aba Notificações com a câmera do celular (mesmo Wi-Fi) e ele vira um controle remoto: música, volume, ligação, comandos, envio de textos, links e arquivos para o PC.
- **Notificações:** WhatsApp, Teams e o Vincular ao Celular do Windows aparecem na ilha com o logo do app. No Linux, qualquer notificação do sistema (inclusive KDE Connect e GSConnect).
- **Bluetooth:** conecte e desconecte fones e caixas de som com um clique.
- **Bateria e hora** sempre visíveis, com aviso em 15%.
- **Sobre este PC:** a ficha completa da máquina (processador, memória pente a pente, discos, rede, saúde da bateria, BIOS, TPM, Secure Boot, BitLocker), com CPU, RAM e **temperatura** ao vivo e avisos como "bateria gasta" ou "disco quase cheio". Dá para copiar tudo ou salvar um relatório.
- **Pesquisa com resumo:** busca na web, lê as primeiras páginas e a IA resume com as fontes.
- **Apps:** importe os atalhos da área de trabalho e do menu Iniciar (com o ícone real de cada app) e abra tudo pela ilha.
- **Voz:** "toca Legião Urbana", "pausa", "abre o Elo", "conecta o AirPods", "vai chover hoje?", "pesquisa o preço do dólar", "manda pro celular: comprar pão". A resposta também é falada.

## Instalar

### Windows 10 e 11

| Seu Windows | Baixar |
|---|---|
| 64 bits (a maioria) | **[Jarvis-Setup-x64.exe](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-Setup-x64.exe)** |
| ARM (Surface Pro X, Snapdragon) | [Jarvis-Setup-arm64.exe](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-Setup-arm64.exe) |
| Sem instalar (portátil) | [Jarvis-Portatil.exe](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-Portatil.exe) |

Se aparecer "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**. O aviso aparece porque o app não tem a assinatura paga da Microsoft.

O Jarvis abre como usuário comum. Para ver TPM, Secure Boot e BitLocker, use **Abrir como administrador** em "Sobre este PC". Ligue **Iniciar com o Windows** em Ajustes para ele abrir sozinho. O Windows de 32 bits não é suportado.

### Linux (Ubuntu, Debian, Mint, Fedora, Arch e outros)

| Distribuição | Baixar |
|---|---|
| Ubuntu, Debian, Mint, Pop!_OS | **[Jarvis-amd64.deb](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-amd64.deb)** · [ARM](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-arm64.deb) |
| Qualquer distribuição | **[Jarvis-x86_64.AppImage](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-x86_64.AppImage)** · [ARM](https://github.com/Eduardo-Alvs/Jarvis/releases/latest/download/Jarvis-arm64.AppImage) |

```bash
sudo apt install ./Jarvis-amd64.deb          # .deb
chmod +x Jarvis-x86_64.AppImage && ./Jarvis-x86_64.AppImage   # AppImage
```

Para todos os recursos, instale também (o `.deb` já sugere):

```bash
sudo apt install playerctl bluez pulseaudio-utils network-manager pciutils xdotool
```

Sem eles o Jarvis abre normalmente, só sem aquele recurso: `playerctl` cuida da música, `bluez` do Bluetooth, `pactl` do volume, `nmcli` do Wi-Fi e `xdotool` do Teams fora do Jarvis. A ilha transparente precisa de um ambiente com compositor (GNOME, KDE, Cinnamon, XFCE com compositor ligado). No Wayland, "ficar por cima de tudo" depende do ambiente; no X11 funciona sempre.

## Atalhos

| Atalho | Ação |
|---|---|
| `Ctrl+Alt+J` | abre e fecha o painel |
| `Ctrl+Alt+Espaço` | fala um comando (aperte de novo para cancelar) |
| `Esc` | recolhe |
| segurar e arrastar | move a ilha para os lados (ou a bolinha para qualquer canto) |
| dois cliques | volta a ilha para o centro |

## Contas e chaves

Nada é obrigatório para começar. O que pede uma conta grátis:

- **Bot de IA ilimitado:** clique no nome do bot e em **Entrar** (OpenRouter, Groq ou Gemini).
- **Comandos de voz:** a transcrição usa o Groq. Entre no Groq pela tela do bot e a voz passa a funcionar.
- **Responder pelo balão:** conecte o WhatsApp do Jarvis uma vez (QR na aba Chats). Clicar na notificação abre a conversa na versão web, dentro do Jarvis.
- **Spotify:** a busca precisa de um app grátis no painel de desenvolvedor do Spotify; o passo a passo aparece no próprio Jarvis.

As chaves ficam guardadas criptografadas pelo sistema (DPAPI no Windows, chaveiro no Linux).

## Limitações

- **Resposta rápida e controle de chamada** dependem da página do WhatsApp Web e do Teams. Se a Microsoft ou a Meta mudarem a página, pode parar de funcionar até um ajuste.
- **Bot sem conta:** responde 1 vez a cada 45 segundos.
- **Spotify:** o player deles não funciona dentro de outros apps. O Jarvis toca a mesma música pelo YouTube Music.
- **Chaves de segurança:** passkeys e chaves USB ficam desligadas nos sites abertos no Jarvis. Entre com senha, código ou celular.
- **Navegadores:** o motor é sempre o Chromium do Jarvis. "Edge" ou "Firefox" mudam a busca, os favoritos e a proteção, com login separado do programa instalado. O Google às vezes recusa login em navegadores embutidos.
- **Tor:** esconde o seu IP, mas não disfarça o computador como o Tor Browser oficial.
- **Ocultar IP:** os servidores do VPN Gate são de voluntários, guardam registros e não têm bloqueio automático se a VPN cair. Não use para nada sensível.
- **Cotações:** podem ter até 15 minutos de atraso.
- **Nome do atendente:** vale para mensagens de texto, não para legendas de fotos e arquivos.
- **Notebooks:** os arquivos ficam no PC, mas os trechos usados na resposta vão para a IA escolhida.
- **Bluetooth:** o atalho rápido funciona com áudio (fones e caixas). Desconectar pelo Jarvis desliga o áudio do aparelho; para ele reconectar sozinho, use "Conectar" de novo.
- **iPhone:** o iOS não deixa outros apps repassarem notificações; use o "Vincular ao Celular" do Windows.
- **Como administrador**, o Windows bloqueia arrastar arquivos e links para o Jarvis. Abra normalmente para usar esse recurso.
- **Linux:** a aba "Sobre este PC" mostra menos detalhes que no Windows.
- **Temperatura no Windows:** sem programas extras, o Windows só mostra o sensor da placa (e pede administrador). Para ver o processador, cada núcleo, a placa de vídeo e o SSD, deixe o [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) aberto: o Jarvis lê os sensores dele. Placas NVIDIA aparecem sozinhas. No Linux, os sensores do kernel já trazem tudo.
- **Modo "sempre ouvindo"** gasta a cota grátis do Groq mais rápido.

## Desenvolver

```bash
npm install
npm start           # abre o Jarvis a partir do código
npm run dist:win    # instaladores do Windows em dist/
npm run dist:linux  # AppImage e .deb em dist/ (rode no Linux)
```

Para publicar uma versão: `git tag vX.Y.Z && git push origin vX.Y.Z`. O GitHub Actions gera os instaladores do Windows e do Linux e cria o Release sozinho.

## Licença

MIT
