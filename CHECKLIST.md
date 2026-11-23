# CHECKLIST — Axios 16E ⟵ visual UI24r

Atualizar a cada avanço. `[x]` feito · `[~]` em andamento · `[ ]` pendente · `[!]` bloqueado.

## Fase 0 — Setup
- [x] Criar pasta `contexto/` e índice `contexto.md`
- [x] Criar arquivos de contexto (descobertas, decisões, ambiente, glossário)
- [x] Criar este checklist

## Fase 1 — Análise de viabilidade (ATUAL)
- [x] Identificar arquitetura da UI24r (web app / Linux / Chromium)
- [x] Identificar arquitetura da Axios (LVGL / C embarcado)
- [x] Analisar APP.exe (simulador LVGL, PDB do fabricante)
- [x] Analisar DFUTool.exe (flasher via rede, sem cripto, UI chinesa)
- [x] Analisar formato SP1/SP6 (header 256B + corpo codificado 16 símbolos)
- [x] Confirmar incompatibilidade de paradigmas de UI
- [x] Escrever RELATORIO-VIABILIDADE.md
- [~] Usuário validar relatório e decidir avançar

## ★ NOVO RUMO — App de controle externo (sem firmware)
- [x] Decidir pivô (ver contexto/02-decisoes.md)
- [x] Pistas de protocolo no APP.exe (web UI, comandos CHAVE=valor, discover)
- [x] Usuário: IP da mesa + abrir `http://axios16e/` no Chrome
- [x] Transporte confirmado: WebSocket binário `ws://axios16e:8088/`
- [x] Script de coleta Node (`ferramentas/coleta-axios.js`) testado em mock
- [x] Usuário: rodar coleta-axios.js (baixa app web + log WS com marcadores)
- [x] Usuário: salvar HAR com conteúdo no Chrome (mensagens nos 2 sentidos)
- [x] App web = LVGL em WebAssembly (WASM extraído)
- [x] Frame + CRC-16/MODBUS + comandos decifrados (round-trip 8.624/8.624)
- [x] Lib `ferramentas/axios-proto.js` + ferramenta `mapear-axios.js` (testadas em mock)
- [x] Usuário: rodar mapear-axios.js (CH1: fader, pan, mute, solo, 48V) — conexão estável
- [x] Escala fader → dB: 1200 + 10×dB (confirmada)
- [x] Mapear CH2: regra entre canais = base + (n−1)×62 (confirmada)
- [x] Mute: 0 = mutado; gain = dB direto; send: bit15 = PRE
- [ ] Confirmar: solo real, hi-z/phase (sentido), delay (unidade), main L/R sends, pan centro, sends AUX2-8/FX
- [ ] Mapear: EQ, gate, comp, DCA, mute group, link, nomes/cores dos canais, AUX masters, MAIN, meters por canal
- [ ] Teste de escrita controlado
- [ ] Mapa de IDs completo (fader, mute, solo, pan, gain, EQ, comp, sends, DCA, main, meters)
- [ ] Escala fader → dB
- [ ] Teste de escrita controlado (1 comando, canal sem som)
- [ ] Protótipo HTML visual estilo UI24r com driver simulado (mock)
- [ ] Driver Axios real (conectar, ler estado, enviar comandos, meters)
- [ ] Camada de drivers multi-mesa (adapter) — UI24 como 2º driver
- [ ] PWA para tablet/celular

## (CANCELADO) Fases 2–4 abaixo — modificação de firmware

## Fase 2 — Engenharia reversa do pacote (SÓ SE APROVADO)
- [ ] Quebrar codificação do corpo SP1/SP6 (mapa de substituição)
- [ ] Entender header de 256B (assinatura? checksum? metadados?)
- [ ] Verificar se há assinatura que impeça repack (brick-safe?)
- [ ] Montar/desmontar um SP e re-empacotar um idêntico (round-trip) p/ provar reversibilidade
- [ ] Identificar onde moram os assets/UI dentro do SP6

## Fase 3 — Prova de conceito visual (SÓ SE APROVADO)
- [ ] Rodar APP.exe (simulador) e mapear telas atuais da UI LVGL
- [ ] Mockup HTML do visual-alvo (inspirado UI24r, assets próprios)
- [ ] Definir paleta/tipografia/layout LVGL equivalente

## Fase 4 — Implementação (SÓ SE VIÁVEL E APROVADO)
- [ ] Obter/recriar fonte do projeto LVGL ou patch binário dos assets
- [ ] Recompilar/editar UI
- [ ] Re-empacotar SP1/SP6 válidos
- [ ] Plano de recuperação anti-brick ANTES de gravar
- [ ] Gravar via DFUTool e testar

## Riscos registrados
- [!] Assinatura de firmware pode impedir repack (bloqueio real).
- [!] Sem código-fonte LVGL do fabricante → recompilar é inviável; só patch binário.
- [!] Sem toolchain/chave do fabricante.
- [!] Risco de brick sem método de recuperação confirmado.
