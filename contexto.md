# contexto.md — Índice mestre

> Índice de navegação para o Claude. **Leia só o arquivo que interessa à tarefa atual**, não todos.

## Objetivo do projeto
Avaliar e (se viável) replicar o visual/organização do software **Soundcraft UI24r** na mesa **Duonn Axios 16E**, propriedade do usuário, para uso próprio.
Entregável final pretendido: `arquivo.SP1` + `arquivo.SP6` (pacotes de firmware da Axios).
Entregável da fase atual: **relatório de viabilidade** (sem modificar firmware).

## Estado atual
- **PIVÔ (2026-11-23):** não mexer no firmware. Novo objetivo = app de controle externo estilo Mixing Station, com visual inspirado na UI24r. Entregáveis SP1/SP6 **cancelados**.
- **Protocolo decifrado** (frame + CRC + comandos). Falta mapear IDs → controles (arquivo 06).
- **Plano do app aprovado (2026-11-23)** → ver `contexto/08-plano-app.md`. Monorepo npm workspaces: `shared/`, `bridge/`, `app/`. Git iniciado (branch `main`).
- Fase atual: ver topo do `CHECKLIST.md`.

## Índice de arquivos de contexto

| Arquivo | Quando ler |
|---|---|
| [contexto/01-descobertas-tecnicas.md](contexto/01-descobertas-tecnicas.md) | Fatos técnicos confirmados sobre os dois firmwares (formatos, libs, encoding). Ler antes de qualquer trabalho técnico. |
| [contexto/02-decisoes.md](contexto/02-decisoes.md) | Registro de decisões tomadas (ADR). Ler para entender *por que* o projeto está no caminho atual. |
| [contexto/03-ambiente-ferramentas.md](contexto/03-ambiente-ferramentas.md) | Ferramentas disponíveis/ausentes na máquina, interpretadores, caminhos. |
| [contexto/04-glossario.md](contexto/04-glossario.md) | Termos: SP1/SP6, LVGL, DFU, ext2, etc. |
| [contexto/05-protocolo-controle.md](contexto/05-protocolo-controle.md) | Histórico da descoberta do protocolo (evidências, coleta). |
| [contexto/06-protocolo-binario.md](contexto/06-protocolo-binario.md) | **Especificação do protocolo decifrado** (frame, CRC, comandos, mapa de IDs). Ler para qualquer trabalho no driver/app. |
| [contexto/08-plano-app.md](contexto/08-plano-app.md) | **Plano aprovado do app** (arquitetura ponte+app, fases F0–F7, orquestração de agentes). Ler antes de qualquer tarefa de desenvolvimento. |
| [contexto/09-roteiros-captura.md](contexto/09-roteiros-captura.md) | Roteiros S1–S10 de captura com a mesa (F1). |
| [shared/src/](shared/src/) | Contrato ponte⇄app: `model.ts` (modelo neutro, caminhos `ch.1.fader`), `messages.ts` (JSON WS). |
| [contexto/07-telas-axios.md](contexto/07-telas-axios.md) | Estrutura das telas do app oficial (abas, strip, detalhe do canal). Ler ao desenhar a interface. |
| [ferramentas/](ferramentas/) | `axios-proto.js` (lib), `mapear-axios.js` (mapear IDs ao vivo), `coleta-axios.js` (coleta passiva). |
| [CHECKLIST.md](CHECKLIST.md) | Progresso passo-a-passo. Atualizar a cada avanço. |
| [RELATORIO-VIABILIDADE.md](RELATORIO-VIABILIDADE.md) | Relatório de viabilidade (entregável da fase atual). |

## Arquivos-fonte (não versionados aqui, são binários do usuário)
- `AXIOS 16 E/` — firmware da Duonn Axios 16E (.SP1, .SP6, APP.exe, DFUTool.exe).
- `ui24v3-v3.5/` — firmware da Soundcraft UI24r (imagens Linux ext2 + web app).

## Regras de trabalho
- Não modificar firmware sem aprovação explícita do usuário para a fase seguinte.
- Visual = réplica fiel da UI24r (uso pessoal). Sprites/fontes originais ficam só na máquina: `referencia/` (via `ferramentas/baixar-ui24-demo.js`) → `app/public/ui24/` (via `ferramentas/preparar-skin-ui24.js`, roda no predev/prebuild). Ambos no .gitignore — nunca versionar/redistribuir; sem logos de marca. Gabarito: `referencia/ui24-shots/`.
- Respostas ao usuário: diretas, listas, concisas (usuário tem TDAH).
