# Pisca-Pisca

Pisca-pisca de Natal para o GNOME Shell. Um cordão de luzinhas fica pendurado sob a barra superior e outro se enrola na Ubuntu Dock, piscando como a caixinha de controle dos pisca-piscas de verdade.

**[Read in English](README.md)**

![Luzinhas de Natal sob a barra superior e enroladas na Ubuntu Dock: lâmpadas, fio de fada, cascata e chuva de meteoros, as luzes mudando de tamanho, curva, espaço e cores pela janela de configurações, depois as piscadas de uma notificação e a contagem do Ano-Novo](docs/pisca-pisca.pt-BR.gif)

## O que ele faz

- **Barra superior e dock.** Um cordão sob a barra superior e outro na Ubuntu Dock: enrolado entre os ícones ou na borda. A dock pode estar à esquerda, embaixo ou à direita, e cada monitor com dock ganha o seu cordão.
- **Quatro modelos:** lâmpadas, fio de fada (pontinhos de LED num fio fino de cobre), cascata (fios curtos de LED pendurados, como pingentes de gelo) ou chuva de meteoros (tubos transparentes em que a luz escorre, como chuva).
- **Efeitos** como os de um controlador de verdade: Alternado, Ondas, Sequencial, Cintilante, Combinação (um de cada vez) e Fixo.
- **Cores:** Clássico, Festa e Gelo, ou uma cor só: Branco quente, Dourado ou Branco frio.
- **Do seu jeito:** velocidade, brilho, tamanho das lâmpadas, espaço entre elas e o quanto o fio cai.
- **Contagem à meia-noite:** na véspera de Natal e no Réveillon, o cordão vai acendendo nos últimos dez segundos antes da meia-noite e depois comemora por um minuto (em dourado e prata no Ano-Novo).
- **Piscar com notificações:** piscadas rápidas quando chega uma notificação (duas, ou até cinco), menos no modo Não perturbe.
- **Configurações rápidas:** um botão Pisca-Pisca liga e desliga as luzes, troca o efeito e conta os dias até o Natal.
- **Não atrapalha:** os cliques passam direto pelas luzes.
- **Poupa a bateria:** as luzes ficam paradas (mas acesas) com a tela bloqueada, quando as animações estão desligadas na Acessibilidade e, se você quiser, fora da tomada. No modo Fixo, nada é redesenhado.
- Em português e inglês.

## Requisitos

- GNOME Shell 50 (por exemplo, Ubuntu 26.04 LTS).
- Para a dock: a Ubuntu Dock. A Dash to Dock, que deu origem à Ubuntu Dock, deve funcionar também, mas ainda não foi testada.

## Instalação

1. Baixe o `pisca-pisca@rkosmel.github.io.shell-extension.zip` da [versão mais recente](https://github.com/rkosmel/pisca-pisca/releases/latest).
2. Instale:

   ```sh
   gnome-extensions install --force pisca-pisca@rkosmel.github.io.shell-extension.zip
   ```

3. Saia da sessão e entre de novo. No Wayland, o GNOME só carrega extensões novas no login.
4. Ligue no app Extensões, ou com:

   ```sh
   gnome-extensions enable pisca-pisca@rkosmel.github.io
   ```

Para remover: `gnome-extensions uninstall pisca-pisca@rkosmel.github.io`.

## Configurações

Abra as configurações rápidas no canto superior direito, clique na setinha ao lado de **Pisca-Pisca** e escolha **Configurações**. Elas também estão no app Extensões, ou:

```sh
gnome-extensions prefs pisca-pisca@rkosmel.github.io
```

## Como foi feito

Fiz o Pisca-Pisca com o [Claude Code](https://claude.com/claude-code): as ideias e as decisões são minhas, e o código foi gerado por IA. Por isso ele está aqui e não no extensions.gnome.org, cujas [regras de revisão](https://gjs.guide/extensions/review-guidelines/review-guidelines.html) não aceitam extensões geradas por IA. Todo arquivo do código traz o aviso que os revisores pedem.

Próximo passo: estudar o código linha por linha, reescrever o que for preciso até eu conseguir manter tudo sozinho e enviar ao extensions.gnome.org até o Natal de 2027.

## Desenvolvimento

Para gerar o zip a partir do código:

```sh
cd extension
gnome-extensions pack . --extra-source=lib --extra-source=icons --podir=../po --force
```

O `dev/devkit.sh` abre um GNOME Shell isolado numa janela, e o `dev/test-shell.sh` roda um sem tela, para capturas e testes. Os dois usam configurações, pasta de extensões e D-Bus próprios, longe da sua sessão de verdade.

## Licença

[GPL-2.0-or-later](LICENSE)
