# Plano — App de controle "estilo Mixing Station" para a Duonn Axios 16E

## Contexto
- O usuário não suporta a interface oficial da Axios 16E (LVGL). Mexer no firmware (SP1/SP6) foi **descartado**: risco de brick e possível assinatura.
- Alternativa adotada: **controle externo**, como o Mixing Station. Um app próprio com visual e organização **inspirados na UI24r** (sem copiar assets da Soundcraft) conversa com a mesa pela rede.
- O protocolo já foi decifrado: WebSocket binário `ws://axios16e:8088/`, frame `80|LEN|CMD|payload|CRC16-MODBUS`, READ `06` / WRITE `03` / NOTIFY `25`.
  - A lib [ferramentas/axios-proto.js](r:/Desenvolvimento/Reuel%20Sena%20Dev/projetos/audio-mix/ferramentas/axios-proto.js) refaz 100% de 8.624 frames reais.
  - Regra entre canais confirmada: `ID = base + (n−1)×62`.
  - Valores: fader `1200+10×dB`, mute `0=mutado`, gain em dB, phase `0=invertido`, delay `0,1 ms` (400 = 40,0 ms ✔), send com `bit15=PRE`.
- Decisões do usuário (2026-11-23):
  - aparelhos: **tablet Android, PC Windows e celular**;
  - **ponte rodando num PC/notebook**;
  - **V1 completa**: mixer, detalhe do canal, EQ, gate, comp, DCA, mute groups, cenas, AUX, FX, main.

## Arquitetura
```
[Tablet/Celular/PC navegador]  ⇄ JSON/WS ⇄  [PONTE Node no PC]  ⇄ binário/WS ⇄  [Axios 16E]
   app web (PWA)                              - driver por mesa (adapter)
   visual estilo UI24                         - estado único em memória
                                              - 1 conexão estável com a mesa
```
- **Ponte (`bridge/`)**: Node 22 + TypeScript.
  - Uma única conexão com a mesa: keepalive `READ 0x0001`, reconexão automática, `Host/Origin: axios16e`.
  - Mantém o **estado normalizado** e o distribui a N clientes.
  - Agrupa movimentos de fader (~30 ms) e ignora os NOTIFY duplicados (a mesa repete ~5×).
  - Faz polling de meters só das telas visíveis.
- **Modelo neutro (camada "Mixing Station")**: caminhos genéricos como `ch.1.fader` em dB, `ch.1.mute` (bool), `ch.1.send.aux3`.
  - Cada driver traduz para a sua mesa: `AxiosDriver` agora, `MockDriver` para desenvolvimento, `UI24Driver` no futuro.
- **App (`app/`)**: Vite + React + TypeScript, PWA instalável em tela cheia no Android.
  - Meters em canvas a ~20 fps; layout responsivo para tablet paisagem, celular retrato e PC.
- **Segurança**:
  - **modo somente-leitura ligado por padrão**; escrita habilitada pelo usuário;
  - confirmação para 48V;
  - limite de taxa de escrita;
  - botão "pânico": mutar o MAIN.

## Orquestração de agentes
O Claude principal (Opus 5.5) atua como **orquestrador**: quebra as fases em tarefas, escreve um briefing curto por agente (objetivo, arquivos, critério de pronto, ponteiros para `contexto/*.md`), integra o resultado, revisa e roda a verificação.

| Tipo de tarefa | Agente | Exemplos |
|---|---|---|
| Simples / média | **Sonnet 5.5, effort medium** | componentes de UI (fader, knob, meter, botões), CSS/tema, telas a partir de spec, MockDriver, testes unitários, fixtures do HAR, docs/checklist |
| Complexa | **Opus 5.5, effort medium** | AxiosDriver (sincronização de estado, eco/duplicatas, reconexão), decifrar comandos ainda desconhecidos (`04`, `2e`, `71`, nomes/cenas), análise do WASM, modelo neutro multi-mesa, revisão de arquitetura e de bugs |

Regras:
- Tarefas independentes rodam em paralelo; tarefas de código em paralelo usam `isolation: worktree`.
- Máximo de ~4 agentes simultâneos.
- O orquestrador nunca refaz o trabalho de um agente: revisa e pede correção.
- Ações que exigem a mesa física (capturas, testes ao vivo) são feitas **pelo usuário**, guiado por roteiros curtos.

## Fases

### F0 — Fundação (orquestrador + Sonnet)
- `git init` local.
- Estrutura `bridge/`, `app/`, `shared/` (tipos do modelo neutro).
- Migrar `axios-proto.js` para `bridge/src/drivers/axios/proto.ts`, mantendo a API (`encode`, `decode`, `read`, `write`, `chId`, `faderToDb`, `sendDecode`…).
- Testes (vitest) usando `captura/har-ws-*.txt` como fixtures: round-trip, CRC e escalas.
- Copiar este plano para `contexto/08-plano-app.md` e indexar em `contexto.md`.

### F1 — Mapeamento completo (Opus + usuário com a mesa)
- **Ferramenta nova `dump-axios.js`**, só leitura. Lê em blocos todos os IDs `0x0000–0x0FFF` via READ e salva um snapshot.
  - **Fluxo de diff**: snapshot → usuário mexe em 1 controle → novo snapshot → diff. Encontra IDs mesmo sem NOTIFY.
- Atualizar `mapear-axios.js` para registrar **todos** os CMDs, não só 03/25, e capturar nomes de canal, cores e solo.
- Roteiros curtos por área (1 sessão de ~10 min cada):
  1. EQ (bandas, freq, Q, ganho, tipo)
  2. gate
  3. comp
  4. AUX masters + sends on fader
  5. FX (DIGI-FX)
  6. DCA + mute groups
  7. main/link
  8. cenas
  9. nomes, cores e solo
  10. meters por canal
- Saída: tabela `bridge/src/drivers/axios/params.ts` com ID, tipo, escala e caminho neutro, mais `contexto/06` atualizado.

### F2 — Ponte (Opus: driver · Sonnet: mock/servidor)
- `MockDriver`: mesa simulada com estado e meters animados. Permite desenvolver sem a mesa e opcionalmente reproduzir o HAR.
- `AxiosDriver`:
  - conecta e lê o estado inicial em blocos;
  - aplica NOTIFY e envia WRITE com ack pelo eco;
  - modo leitura/escrita.
- Servidor HTTP que serve o app + WS JSON para os clientes:
  - mensagens: `snapshot`, `set`, `patch`, `meters`, `status`;
  - descoberta da mesa (nome `axios16e`, fallback `172.14.52.1`).

### F3 — Design system + Mixer (Sonnet, com revisão do orquestrador)
- Tema escuro inspirado na UI24 (tokens de cor e tipografia), com componentes:
  - fader vertical com toque/arrasto e duplo toque = 0 dB;
  - meter;
  - knob/slider de pan;
  - botões M/S/48V.
- **Tela Mixer**:
  - strips lado a lado, com rolagem horizontal no tablet e no celular;
  - nome, cor, gain, M/S, pan, meter e fader com valor em dB;
  - MAIN fixo à direita;
  - barra de abas: Canais, AUX, FX, DCA, Main, Cenas, Config.
- Validação visual com o MockDriver + screenshots, compartilhados com o usuário (página HTML de acompanhamento).

### F4 — Telas restantes (Sonnet por tela · Opus para EQ/dinâmica)
- **Detalhe do canal**: cada parâmetro com controle próprio (sem o "fader universal" da Axios):
  - gain, delay, phase, 48V, Hi-Z;
  - **EQ gráfico interativo**, gate e comp com curvas;
  - sends AUX/FX com PRE/POS;
  - DCA/mute group;
  - copiar/colar.
- **AUX/FX "sends on fader"** (estilo UI24): ao escolher um AUX, os faders passam a controlar os sends.
- DCA, mute groups, FX (DIGI-FX), Main/link, Cenas (salvar/chamar), Config (conexão, modo escrita, tema).

### F5 — Ao vivo com a mesa (usuário + orquestrador)
1. Ponte em **somente-leitura**: comparar o app com a tela oficial (faders, mutes, meters).
2. **Teste de escrita controlado**: 1 comando num canal sem som (ex.: fader do CH16) → confere o eco e a tela oficial.
3. Liberar a escrita por área: faders/mutes → detalhe → EQ/dinâmica → cenas.

### F6 — Robustez e entrega
- Multi-cliente simultâneo (tablet + celular + PC), testes de queda de WiFi, desempenho dos meters.
- PWA (ícone, tela cheia, manter a tela ligada).
- Inicializador Windows (`Iniciar-Mixer.bat`, depois um `.exe` via Node SEA) que abre a ponte e mostra o QR code/URL para o tablet.
- Recomendar a mesa em **modo Station ou cabo LAN**: o modo AP derrubou o PC 3× em 7 min.

### F7 — Futuro (fora da V1)
- `UI24Driver` (protocolo público), para validar a arquitetura multi-mesa.
- Layouts personalizáveis.
- App Android nativo (TWA/Capacitor), se a PWA não bastar.

## Arquivos-chave
- Reusar: `ferramentas/axios-proto.js`, `ferramentas/mapear-axios.js`, fixtures `captura/har-ws-*.txt`, `captura/mapa-*/eventos.txt`.
- Contexto: `contexto/06-protocolo-binario.md` (spec), `contexto/07-telas-axios.md` (telas oficiais), `CHECKLIST.md` (será reorganizado pelas fases F0–F7).
- Novos (representativos):
  - `bridge/src/drivers/axios/{proto,params,driver}.ts`
  - `bridge/src/drivers/mock/driver.ts`
  - `bridge/src/server.ts`
  - `shared/model.ts`
  - `app/src/components/{Fader,Meter,Pan,Strip}.tsx`
  - `app/src/views/{Mixer,Channel,Aux,Dca,Fx,Scenes,Settings}.tsx`

## Verificação
- **Unitário**: `npm test` — round-trip dos 8.624 frames do HAR, CRC, escalas (fader/send/delay/pan) e `chId` para os 16 canais.
- **Integração sem mesa**: ponte + MockDriver + app; 2 navegadores abertos → mexer num fader reflete no outro; meters animados; reconexão ao matar o mock.
- **Visual**: screenshots por tela em tablet paisagem, celular retrato e PC, aprovados pelo usuário.
- **Ao vivo**:
  - checklist F5 (somente leitura → 1 escrita → liberação por área);
  - critério: valor no app = valor na tela oficial, e o eco da mesa confirma cada escrita;
  - 30 min contínuos sem perda de controle.

## Riscos
- Parâmetros sem NOTIFY (nomes, cenas, solo) podem usar comandos não decifrados → `dump-axios.js` (diff de snapshot) + análise do WASM pelo agente Opus.
- Instabilidade do WiFi em modo AP → Station/LAN + reconexão.
- A escrita errada de um parâmetro é reversível (não é firmware), mas pode causar ruído ao vivo → somente-leitura por padrão, liberação gradual e botão pânico.

## Shows / Snapshots / Cues (2026-11-30)
- Implementado **por software na ponte** (`bridge/src/library.ts`, arquivo `bridge/library-<driver>.json`, fora do git): a Axios só tem cenas planas (cmds 01/11/10).
- **Snapshot** = captura de todo o estado restaurável (sem 48V); **LOAD** escreve na mesa só o que difere do estado atual. **Cue** = diff sobre o snapshot. **Show** = conjunto de 26 snapshots; NEW/RENAME/DELETE/IMPORT/EXPORT (JSON).
- Exige ESCRITA e confirmação para carregar. Cenas nativas da mesa continuam em "MIXER SCENES (MESA)" (Settings → SHOWS).
