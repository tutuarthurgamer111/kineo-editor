# Como contribuir

Obrigado por querer ajudar o Corta Fácil!

## Reportar problemas

Abra uma *issue* contando:
- o que você fez, o que esperava e o que aconteceu;
- a versão do app (menu ⓘ) e do Windows;
- se possível, o tipo de arquivo de vídeo usado (formato, resolução, celular/câmera).

## Enviar mudanças

1. Faça um *fork* e crie um branch: `git checkout -b minha-melhoria`
2. Rode o app com `npm start` e teste sua mudança (pré-visualização **e** exportação)
3. Faça commits pequenos e com mensagens claras
4. Abra um *pull request* explicando o que mudou e por quê

## Diretrizes

- Interface e textos em português do Brasil; código comentado em português.
- Sem dependências pesadas novas sem conversar antes numa *issue*.
- Tudo que aparece na prévia precisa sair igual na exportação — os dois usam `renderFrame()` em `src/app.js`.
- Mantenha o app funcionando offline (exceto o download inicial do modelo de legendas).

## Ideias de tarefas

- Tradução da interface (inglês, espanhol)
- Suporte a macOS e Linux no build
- Chroma key (fundo verde)
- Curvas de velocidade e keyframes de volume
- Legendas com tempo palavra a palavra (Whisper com timestamps por palavra)
