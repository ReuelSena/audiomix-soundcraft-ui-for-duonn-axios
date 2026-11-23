# CHECKLIST — App de controle Axios 16E (visual estilo UI24r)

Atualizar a cada avanço. `[x]` feito · `[~]` em andamento · `[ ]` pendente · `[!]` bloqueado.
Plano completo: [contexto/08-plano-app.md](contexto/08-plano-app.md). Agente responsável entre colchetes: **[S]** Sonnet 5.5 medium · **[O]** Opus 5.5 medium · **[U]** usuário com a mesa · **[Orq]** orquestrador.

## ▶ FASE ATUAL: F5 passo 1 (ponte somente-leitura na mesa real) · F1 sessões [U] · F4 telas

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
  - [ ] EQ · [ ] Gate · [ ] Comp · [ ] AUX masters/sends · [ ] FX · [ ] DCA + mute groups
  - [ ] Main/link · [ ] Cenas · [ ] Nomes/cores/solo · [ ] Meters por canal
- [ ] Análise de comandos desconhecidos (`04`, `2e`, `71`) e WASM se necessário [O]
- [ ] `params.ts` completo + `contexto/06` atualizado [O]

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
- [~] AUX/FX sends-on-fader ✔ · DCA · Mute groups · FX · Main/link · Cenas · Config [S]

## F5 — Ao vivo com a mesa
- [ ] Ponte em somente-leitura: app = tela oficial [U+Orq]
- [ ] Teste de escrita controlado (fader CH16 sem som) [U+Orq]
- [ ] Liberar escrita por área [U+Orq]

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
