# 09 — Roteiros de captura (F1)

Uma sessão = uma área, uns 10 minutos. Ferramenta: `node ferramentas/dump-axios.js`. Ela só lê, nunca altera a mesa.
Como funciona:
1. Tira uma "foto" de todos os valores da mesa.
2. Você mexe em **um** controle no app oficial.
3. Digita o rótulo + Enter.
4. Ela tira uma nova foto e mostra o que mudou.

## Regras de ouro
- **Um controle por rótulo.** Mexeu, digitou, esperou a foto terminar, só então mexe no próximo.
- Use valores **fáceis de ler na tela** (ex.: EQ em 1 kHz, +6 dB). Coloque o valor no rótulo: `ch1 eq b2 freq 1k`.
- Botões liga/desliga: clique **uma vez** e coloque no rótulo o estado final, ex.: `ch1 gate on`.
- Sempre use o **CH1**, a não ser que o roteiro peça outro canal.

## S1 — EQ do CH1
`ch1 eq on` · `ch1 eq off` · para cada banda (b1…bN): `freq <valor>`, `gain <valor>`, `q <valor>`, `tipo <nome>` (se existir) · `ch1 eq reset` (se existir)
Anotar também: quantas bandas, faixa de freq/gain/Q que aparece na tela.

## S2 — Gate do CH1
`gate on` · `threshold -40` · `threshold -20` · `attack <v>` · `hold <v>` · `release <v>` · `range <v>` · `gate off`

## S3 — Comp do CH1
`comp on` · `threshold -20` · `ratio 4` · `attack <v>` · `release <v>` · `makeup <v>` · `comp off`

## S4 — AUX
- No detalhe do CH1: `send aux2`, `send aux8`, `send fx1`, `send fx2`, `send left`, `send right`.
- Tela AUX1-8: `aux1 master fader -10`, `aux1 mute`, `aux1 nome`.

## S5 — FX (DIGI-FX)
`fx1 tipo <nome>` · cada parâmetro do efeito (rótulo com nome + valor) · `fx1 retorno fader` · `fx1 mute`

## S6 — DCA e Mute Groups
`dca1 fader -10` · `dca1 mute` · `ch1 atribuir dca1` · `mgrp1 on` · `ch1 atribuir mgrp1`

## S7 — Main / Link
`main fader -10` · `main mute` · `main link L&R` · `link ch1&2`

## S8 — Cenas
`cena salvar 1` · `cena chamar 1` · `cena chamar 2` (anote o que muda)

## S9 — Nome, cor, solo
`ch1 nome TESTE` · `ch1 cor <cor>` · `ch1 solo on` · `ch1 solo off`

## S10 — Meters
Ainda não precisa da ferramenta. Toque um sinal só no CH1 (ex.: celular no mic/linha) por 10 s, depois só no CH2. O HAR do Chrome resolve isso.

## Depois de cada sessão
Volte pra internet e avise. A pasta `captura/dump-<data>/` tem tudo.
