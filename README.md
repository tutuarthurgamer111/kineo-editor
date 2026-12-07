# ✂ Corta Fácil

**Editor de vídeo livre, gratuito e de código aberto para Windows.** Corte, acelere, anime, coloque músicas, figurinhas, transições, filtros e **legendas automáticas com IA** — tudo rodando no seu computador, sem conta, sem marca d'água e sem enviar seus vídeos para lugar nenhum.

![Corta Fácil](docs/screenshot.png)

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

**Projeto**
- Formato e resolução do projeto livres (com ajuste automático de textos e posições)
- Salvar/abrir projetos (`.cfproj`) e salvamento automático com recuperação

## Instalar

Baixe o instalador na página de [Releases](../../releases) e execute `Corta Fácil Setup.exe`.

> Na primeira vez que gerar legendas, o app baixa o modelo de IA (75 a 350 MB, conforme a precisão escolhida). Depois funciona offline.

## Rodar a partir do código

Requisitos: [Node.js](https://nodejs.org) 20 ou mais recente.

```bash
git clone https://github.com/SEU-USUARIO/corta-facil.git
cd corta-facil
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
| `src/app.js` | Toda a interface: linha do tempo, prévia, renderização, keyframes, transições, legendas |
| `src/styles.css` | Tema da interface |

A prévia e a exportação usam **o mesmo código de renderização** em canvas, então o que você vê é o que sai no arquivo. Na exportação, o FFmpeg decodifica os vídeos quadro a quadro na taxa exata, o app compõe cada quadro e envia os pixels de volta ao FFmpeg, que também mixa o áudio.

## Contribuir

Contribuições são muito bem-vindas! Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[MIT](LICENSE). O FFmpeg incluído no instalador é distribuído sob a GPL v3 — veja o arquivo LICENSE para os componentes de terceiros.
