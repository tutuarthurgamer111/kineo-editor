# Kineo

🌐 **Site:** https://tutuarthurgamer111.github.io/kineo-editor/ · ⬇ **[Baixar para Windows](https://github.com/tutuarthurgamer111/kineo-editor/releases/latest)**

**Editor de vídeo livre, gratuito e de código aberto para Windows.** Corte, acelere, anime, coloque músicas, figurinhas, transições, filtros e **legendas automáticas com IA** — tudo rodando no seu computador, sem conta, sem marca d'água e sem enviar seus vídeos para lugar nenhum.

![Kineo](docs/screenshot.png)

## Funções

**Edição**
- Linha do tempo com várias faixas de vídeo, imagem, texto e áudio
- Cortar (dividir no cursor), aparar pelas bordas, mover entre faixas, ímã de encaixe
- Excluir fechando o espaço, duplicar, desfazer/refazer ilimitado
- Velocidade de 0,1× a 10× (o áudio acompanha)
- Congelar quadro, separar o áudio do vídeo
- Tempo em `HH:MM:SS` — clique no contador para digitar e pular para qualquer ponto

**Movimento**
- Keyframes de posição, escala, rotação e opacidade, com 4 tipos de suavização
- Arrastar, girar e redimensionar direto na prévia
- Animações de entrada/saída (fade, zoom, pop, quicar, deslizar, girar, máquina de escrever) e contínuas (pulsar, tremer, flutuar, balançar, Ken Burns)
- 14 transições: dissolver, escurecer, flash, desfoque, empurrar, cortina, círculo, zoom, girar, glitch — com crossfade do áudio

**Efeitos (estilo CapCut)**
- Mais de 25 efeitos: explosão, fogos, flash, estroboscópio, tremor, batida (zoom), glitch, confete, brilhos, corações, neve, chuva, bolhas, zoom lento, giro, desfoque de entrada, tela dividida, espelho, desligar TV, barras de cinema, VHS, granulado, luz vazada, aberração RGB, inverter cores, linhas de velocidade e contagem regressiva
- Intensidade, cor e posição ajustáveis; alguns já vêm com o som
- 15 efeitos sonoros gerados pelo próprio app (livres de direitos): explosão, whoosh, pop, ding, moeda, batida, palma, riser, glitch, laser, bipe de censura…

**Visual**
- 13 filtros prontos + ajuste de brilho, contraste, saturação, matiz, sépia, P&B, desfoque e vinheta
- Modos de mistura, cantos arredondados (picture-in-picture), espelhar
- Textos com 8 estilos, contorno, fundo, sombra e neon
- Mais de 90 figurinhas (emojis) ou qualquer PNG seu

**Legendas automáticas**
- Transcrição com Whisper rodando localmente (português, inglês, espanhol e outros)
- Estilos prontos, modo **karaokê** (destaca a palavra falada)
- Exportar `.srt` para YouTube e outras plataformas

**Exportação**
- MP4 (H.264 ou H.265), WebM (VP9), MOV (ProRes), GIF, MP3 e WAV
- Qualquer resolução: do 360p ao 4K, vertical (Reels/TikTok/Shorts), quadrado ou personalizada
- 15 a 60 fps, três níveis de qualidade
- Salvar o quadro atual como PNG

**Do seu jeito**
- 6 temas (Grafite, Claro, Meia-noite, OLED, Café, Floresta), cor de destaque e tamanho da interface
- Tutorial guiado na primeira vez (opcional, e pode ser revisto quando quiser)

**Projeto**
- Formato e resolução do projeto livres (com ajuste automático de textos e posições)
- Salvar/abrir projetos (`.kineo`) e salvamento automático com recuperação

## Instalar

Baixe o instalador na página de [Releases](../../releases) e execute `Kineo-Setup.exe`.

> Na primeira vez que gerar legendas, o app baixa o modelo de IA (75 a 350 MB, conforme a precisão escolhida). Depois funciona offline.

## Rodar a partir do código

Requisitos: [Node.js](https://nodejs.org) 20 ou mais recente.

```bash
git clone https://github.com/tutuarthurgamer111/kineo-editor.git
cd kineo-editor
npm install
npm start
```

Se o npm avisar sobre scripts de instalação bloqueados, libere-os (eles baixam o Electron e o FFmpeg):

```bash
npm install-scripts approve electron ffmpeg-static onnxruntime-node protobufjs electron-winstaller
npm rebuild
```

Gerar o instalador do Windows:

```bash
npm run dist
```

O instalador fica em `dist/`.

## Como funciona

| Arquivo | Papel |
| --- | --- |
| `main.js` | Processo principal do Electron: janelas, diálogos, FFmpeg (análise, miniaturas, forma de onda, exportação) |
| `preload.js` | Ponte segura entre a interface e o processo principal |
| `transcriber.js` | Processo separado que roda o Whisper (transformers.js + ONNX Runtime) |
| `src/app.js` | Interface principal: linha do tempo, prévia, renderização, keyframes, transições, legendas |
| `src/effects.js` | Efeitos de vídeo (explosão, glitch, confete…) — determinísticos, iguais na prévia e na exportação |
| `src/sfx.js` | Efeitos sonoros sintetizados (Web Audio) e exportação em WAV |
| `src/prefs.js` | Temas, cor de destaque e tamanho da interface |
| `src/tour.js` | Tela de boas-vindas e tutorial guiado |
| `docs/` | Site do projeto (GitHub Pages) |
| `src/styles.css` | Tema da interface |

A prévia e a exportação usam **o mesmo código de renderização** em canvas, então o que você vê é o que sai no arquivo. Na exportação, o FFmpeg decodifica os vídeos quadro a quadro na taxa exata, o app compõe cada quadro e envia os pixels de volta ao FFmpeg, que também mixa o áudio.

## Contribuir

Contribuições são muito bem-vindas! Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE). O FFmpeg incluído no instalador é distribuído sob a GPL v3 — veja [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
