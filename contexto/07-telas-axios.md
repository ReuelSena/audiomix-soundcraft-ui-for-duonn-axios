# 07 — Telas do app oficial da Axios (referência para o app novo)

Fonte: prints do usuário (2026-11-23). Layout 16:9 (1600 px) ou retrato (900 px), LVGL em canvas.

## Barra superior (abas)
CH1-8 · CH9-16 · DIGI-FX · AUX1-8 · DCA1-4 · FADER · MEDIA · SYSTEM (SYSTEM: SCENE, COPY, MUTE GROUP, PHANTOM GROUP, SIGNAL, NETWORK). Ícone de WiFi/conexão no canto.

## Tela de 8 canais (CH1-8)
Por strip: nome (cor do canal), GAIN (valor dB), indicadores G/C (gate/comp), botões 48V / M / S, meter vertical + fader, pan (L–R), valor dB do fader, mini-gráfico dinâmico, **sends AUX1-8 / FX1-2 / MAIN L-R como mini-faders horizontais dentro do strip**. À direita: MAIN (LINK L&R, M, S, 2 faders). Embaixo: barra de meters (1-16, DIGI, FX1, FX2, A1-A8, L, R).

## Tela de detalhe do canal (toque no nome)
- Cabeçalho: setas ◄ nome ► (navega canais), meters de todas as abas, lista de canais à esquerda (2 colunas).
- Centro: nome editável · **GAIN, DELAY (ms), PHASE (Ø)** · **48v, HI-Z** · **PAN** · gráficos **PEQ / GATE / COMP** · cadeia de sinal: INPUT 80% → REC1 IN / INPUT → MIC/LINE 1 → GAIN.
- Direita: nome, MUTE, SOLO, **fader grande**, DCA GROUP 1-4, MUTE GROUP 1-4, LINK (CH1&2), COPY/PASTE, SELECT: PARAMETERS / FADER.
- Embaixo: **16 sends** AUX1-8, FX1-2, LEFT, RIGHT com faders + botões **POS / PRE**.

## Particularidade de edição (difere da UI24)
Ganho e demais parâmetros só mudam **tocando no quadrado do parâmetro e usando o fader grande (universal)**. Na UI24 cada controle tem o próprio elemento. → No app novo, cada parâmetro deve ter controle próprio (melhoria pedida pelo usuário).

## Referência de design (UI24r, a imitar sem copiar assets)
Mixer com faders verticais lado a lado, strips compactos, vista de detalhe por canal (EQ/dinâmica gráficos), AUX/FX como "sends on fader", grupos DCA/Mute.
