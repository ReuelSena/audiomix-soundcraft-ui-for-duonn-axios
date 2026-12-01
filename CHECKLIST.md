# CHECKLIST — App de controle Axios 16E (visual estilo UI24r)

Atualizar a cada avanço. `[x]` feito · `[~]` em andamento · `[ ]` pendente · `[!]` bloqueado.
Plano completo: [contexto/08-plano-app.md](contexto/08-plano-app.md). Agente responsável entre colchetes: **[S]** Sonnet 5.5 medium · **[O]** Opus 5.5 medium · **[U]** usuário com a mesa · **[Orq]** orquestrador.

## ▶ FASE ATUAL: F1 — nomes e cores decifrados e no driver. Pendentes: cenas, meters por canal, link CH1&2, efeitos FX, validar escrita de nome/cor na mesa — ver "RETOMADA"
> **Pendências de teste (usuário, 2026-11-30):** testar na mesa Shows/Snapshots/Cues (sem som ao vivo), escrita de nome/cor e cenas nativas; sinal real em CH1/CH2/CH9 e AUX para confirmar meters.

## F0 — Fundação
- [x] Plano copiado para `contexto/08-plano-app.md` e indexado [Orq]
- [x] `git init` (branch `main`), `.gitignore` (firmware e capturas fora) [Orq]
- [x] Monorepo npm workspaces: `shared/`, `bridge/`, `app/` [Orq]
- [x] Contrato `shared/src/model.ts` + `messages.ts` [Orq]
- [x] Fixtures de teste em `bridge/test/fixtures/` (HAR + mapas) [Orq]
- [x] `bridge/` TS + `proto.ts` (migração de `axios-proto.js`) + `params.ts` + testes vitest [S]

## F1 — Mapeamento completo
- [x] `ferramentas/dump-axios.js` (snapshot de todos os IDs + diff) e `mapear-axios.js` registrando todos os CMDs [S]
- [x] Roteiros de captura por área [Orq] (contexto/09) → sessões com a mesa [U]:
  - [x] EQ (bandas, bypass, filtro, slope decifrados; falta 12 dB Bessel/LR) · [x] Gate · [x] Comp · [~] AUX masters/sends (fader+mute ok; nome pendente) · [~] FX (tipo, params Room, retorno fader/mute FX1, fader FX2) · [~] DCA ✔ (fader, ON, atribuição) · [x] mute groups
  - [x] Main (fader L/R, mute, link) · [x] Cenas: chamar `01`, salvar `11`, renomear `10` (nomes e cena atual guardados na ponte; a mesa não permite ler) — falta testar na mesa e medir o nº máximo de cenas (SCENE_COUNT=32 em shared) · [x] Nomes/cores · [x] Solo · [~] Meters: DIGI (0x0e) e Main L/R (0x2f) confirmados; CH1-16 (0x02..0x09) e FX/AUX (0x29..0x2d) por hipótese — falta sinal real em canal e AUX
- [x] Análise offline dos cmds: `2e` = NOMES (idx 0–15 = CH1–16; idx 29 = AUX2), `71` = status periódico, `04` = eco 01..10 (hipótese: cores) — ver contexto/06 [O]
- [x] Captura com a mesa: nome = cmd `2f` (escrita) e `2e` (leitura/push); cor = `0x0c96+(n-1)`, valores 1..12 (ordem do seletor), 0 = CLR [U+Orq]
- [x] Ler nomes (`2e`) no `AxiosDriver` → `ch.N.name` (CH1–16) e `aux.N.name` (idx 28–35, hipótese) — falta validar com a mesa [O]
- [x] `params.ts` completo (commit 7159a2a) + `contexto/06` atualizado [O]

## F2 — Ponte
- [x] `MockDriver` (estado + meters animados) [S]
- [x] Servidor HTTP + WS JSON (hello/patch/meters/status/set) [S]
- [x] `AxiosDriver` (conexão, keepalive, leitura inicial, NOTIFY, WRITE com eco, reconexão, somente-leitura) [O]

## F3 — Design system + Mixer
- [x] App Vite + React + TS, tema escuro estilo UI24 (tokens) [S]
- [x] Componentes: Fader, Meter, Pan, Botões M/S/48V, Strip [S]
- [x] Tela Mixer (16 canais + MAIN, rolagem, abas) com estado simulado [S]
- [ ] Página HTML de acompanhamento visual (screenshots) [Orq]

## F4 — Telas restantes
- [x] Detalhe do canal (controles próprios por parâmetro) [S] — EQ/Gate/Comp/DCA aguardam F1
- [ ] EQ gráfico interativo, Gate, Comp com curvas [O]
- [~] AUX/FX sends-on-fader ✔ · Painel de efeitos no EDIT → FX SENDS (tipo + 2 parâmetros, estilo UI24) ✔ · DCA · Mute groups · FX · Main/link · Cenas · Config [S] — Shows/Snapshots/Cues ✔ (LCD do header + aba SHOWS em Settings; snapshot = estado inteiro guardado na ponte, cue = diff) + cenas nativas da mesa em "MIXER SCENES"; menu de canal (RENAME/COLOR) ✔

## F5 — Ao vivo com a mesa
- [x] Ponte em somente-leitura: lê 1117 params da mesa real e o app acompanha (2026-11-26) [U+Orq]
- [x] Teste de escrita: CH1 e CH16 — fader, mute, solo, gain, delay, phase, pan, hi-z OK [U+Orq]
- [~] Liberar escrita por área: canais (básico) ✔ · AUX masters, Main, DCA, mute groups, FX, EQ/Gate/Comp, sends ainda sem teste de escrita (solo e Main L+R usam alsoWrite) [U+Orq]

## F6 — Robustez e entrega
- [ ] Multi-cliente (tablet + celular + PC) e queda de WiFi [S]
- [ ] PWA (ícone, tela cheia, tela ligada) [S]
- [ ] Inicializador Windows (`Iniciar-Mixer.bat` → `.exe`) com QR code [S]

## F7 — Futuro
- [ ] `UI24Driver` · layouts personalizáveis · app Android nativo

---
## Histórico concluído (descoberta)
- [x] Viabilidade de firmware analisada → descartada (ver `RELATORIO-VIABILIDADE.md`, `contexto/02-decisoes.md`)
- [x] Protocolo decifrado: WS binário `ws://axios16e:8088/`, CRC-16/MODBUS, READ/WRITE/NOTIFY (8.624/8.624 frames)
- [x] Regra de canais `base + (n−1)×62`; fader `1200+10×dB`; mute 0=mutado; gain dB; phase 0=invertido; delay 0,1 ms (400 = 40,0 ms ✔); send bit15=PRE
- [ ] Pendentes de confirmação: solo real, pan centro, sends AUX2-8/FX/Main (→ F1)

---
## RETOMADA (estado em 2026-11-30)
**Mesa:** modo Station, IP `192.168.0.12` (ws://192.168.0.12:8088/, Host/Origin axios16e). PC e mesa na mesma rede, PC com internet.
**Método que funciona:** `node ferramentas/snapshot-axios.js A.json` → usuário muda UM controle na mesa → `snapshot-axios.js B.json` → `node ferramentas/diff-snapshots.js A.json B.json`. (~1 min por snapshot, 0x0000-0x0fff; só leitura.) Resultados documentados em `contexto/06-protocolo-binario.md`.
**Mapeado (CH1 + 62/canal salvo indicação):** EQ, Gate, Comp, sends AUX/FX/Main, solo, AUX masters (stride 109), Main (fader/mute/link), DCA (stride 9, fader/ON/máscara de canais), mute groups (stride 5), FX1/FX2 (tipo, fader, mute FX1, params do REVERB ROOM).
**Pendentes F1:** cenas (não são registradores → capturar frames de comando com `ferramentas/mapear-axios.js` ao salvar/chamar cena; decifrar cmds `04`,`2e`,`71`), nomes e cores (provável texto), link de canais (CH1&2), meters, escalas dos demais efeitos FX, mute FX2/tipo FX2 (0xba8 = 17?), Bessel/LR 12 dB, bits CH3-16 nas máscaras.
**Código:** `params.ts` completo (EQ/Gate/Comp/solo/AUX/Main/DCA/mute groups/FX tipo+retorno; 43 testes ok, não commitado). Não mapeados em params: nomes/cores, meters por canal, params de FX por tipo, cenas. `alsoWrite` no driver grava solo (0x57+0x58) e Main L+R. Próximo: F5 ponte somente-leitura na mesa real (IP 192.168.0.12).
**Estado de teste a restaurar NA MESA (mexido durante os testes):** CH1: EQ/gate/comp com valores de teste (use RESET), solo off; sends CH1 AUX1-8/FX1-2 em −10 dB e Main L/R CH1 −10; AUX1 e AUX2 fader −10; Main L/R fader −5 dB e MUTADO (link off); DCA1 ON −10 com CH1+CH2, DCA2 −10; mute groups 1 e 2 mutados com CH1 neles; FX1 tipo ROOM duração 4,0 s fader −10 mutado; FX2 fader −10; cenas 1 e 2 sobrescritas.
**Git:** F1/F5 commitados (7159a2a). Árvore limpa em 2026-11-30.
