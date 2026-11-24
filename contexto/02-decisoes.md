# 02 — Decisões (ADR)

Registro cronológico de decisões. Formato: data · decisão · motivo.

## 2026-11-23 · Fase atual = relatório de viabilidade, sem modificar firmware
- **Decisão:** entregar primeiro um relatório de viabilidade; não alterar firmware ainda.
- **Motivo:** usuário (dono da Axios, uso próprio) escolheu "Relatório de viabilidade" como entregável. Modificar firmware é irreversível/arriscado e a viabilidade precisa ser entendida antes.

## 2026-11-23 · Não há "port" direto da UI24r para a Axios
- **Decisão:** descartar a ideia de transferir o front-end da UI24r para a Axios.
- **Motivo:** arquiteturas incompatíveis — UI24r é web app (HTML/Chromium/Linux), Axios é LVGL (C, embarcado). Ver [01-descobertas-tecnicas.md](01-descobertas-tecnicas.md).

## 2026-11-23 · Caminho viável = reescrever a UI LVGL imitando o layout
- **Decisão:** se o projeto avançar, o único caminho realista é redesenhar a própria UI LVGL da Axios, inspirada na organização/visual da UI24r (sem copiar assets Soundcraft).
- **Motivo:** o APP.exe é um simulador LVGL em MSVC → existe um ambiente de desenvolvimento da UI que pode (em tese) ser recompilado. Mas depende de acesso ao código-fonte, toolchain e chave de assinatura do fabricante — todos indisponíveis hoje.

## 2026-11-23 · PIVÔ: controle externo em vez de alterar firmware
- **Decisão:** abandonar modificação de SP1/SP6. Construir app próprio estilo Mixing Station: UI inspirada na UI24r + driver que controla a Axios pela rede.
- **Motivo:** pedido do usuário; zero risco de brick; sem bloqueio de assinatura. APP.exe indica que a mesa tem interface web e comandos em texto → protocolo provavelmente acessível. Ver [05-protocolo-controle.md](05-protocolo-controle.md).
- **Arquitetura alvo:** web app (navegador/tablet) + camada de drivers por mesa (padrão adapter). Driver Axios primeiro; UI24 depois (protocolo público). Ponte local em Node só se o transporte não for WebSocket.
- **Visual:** layout/organização inspirados na UI24r, com assets próprios (sem logos/gráficos Soundcraft).

## Pendências de decisão (aguardando usuário)
- Avançar ou não para engenharia reversa do encoding SP1/SP6?
- Aceitável visual "inspirado" (não idêntico) na UI24r?
- Risco de brick aceitável? (há método de recuperação via DFUTool?)

## 2026-11-24 — Visual fiel à UI24r (refazer skin)
- Usuário rejeitou o visual "inspirado". Exigência: **replicar a UI24r com fidelidade** (uso pessoal; possui as duas mesas).
- Fonte: demo público do web app (`referencia/ui24-demo/`, baixado por `ferramentas/baixar-ui24-demo.js`) + screenshots em `referencia/ui24-shots/` (roteiro `referencia/shoot-ui24-local.mjs`).
- Usa sprites/fontes originais copiados para `app/public/ui24/` por `ferramentas/preparar-skin-ui24.js`. **Nada disso é versionado** (`referencia/`, `app/public/ui24/` no .gitignore). Logos de marca (Soundcraft/Ui/DigiTech/dbx) não são usados → "AXIOS".
- Firmware UI24: web app fica dentro do binário `umixsrv` (200-mixer.img) compactado em formato próprio — não extraído (demo basta).
- Stack mantida (React): Nuxt/SSR não traz ganho num app local servido pela ponte; trocar custaria reescrever o que já existe.
