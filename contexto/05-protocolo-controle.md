# 05 — Protocolo de controle da Axios (controle externo)

Objetivo: controlar a Axios por fora (sem alterar firmware), como o Mixing Station faz.

## Evidências no APP.exe (2026-11-23)
- **Interface web na mesa:** strings `URL: http://%s/` e "You can clear your browser cache and try reconnecting to resolve this problem" → a mesa provavelmente serve uma UI via navegador.
- **Comandos em texto `CHAVE=valor`:** `CMD=SCENEKEYLOCK`, `SCENEKEYLOCK=%s`, `DEVNAME=%s`, `ETH_IP=%s`, `ETH_DHCP=%s`, `WIFI_EN=%s`, `STA_SSID=%s`, `AP_SSID=%s`, `PWD=%s`, `NEWPWD=%s`.
- **Descoberta na rede:** `discover %s`, `GetAdaptersInfo` (enumera placas de rede p/ broadcast).
- **Serial:** `open serial port '%s'` → existe também controle por porta serial.
- **Funções:** `set_scene`, `set_mute_group`, `brief_fader`, `brief_channel`, `save scene %d`, `call scene %d`.
- **Canais/rotas:** `CH%d&%d`, `AUX%d&%d`, `STEREO-FX-AUX%d`, `AUX1-8`, `SENDS ON FADERS`, `INPUT/OUTPUT CHANNEL MAPPING`, `COMPRESSOR`, `REVERB GATE`, `MUTE GROUP`.
- Imports de socket provavelmente por ordinal (nomes ausentes) → protocolo exato (UDP/TCP/WebSocket) **não confirmado**.

## Fatos confirmados pelo usuário (2026-11-23, print da tela NETWORK do APP)
- WiFi da mesa em modo **AP**, SSID `AXIOS16E`. Também suporta modo **Station** (entrar no roteador de casa).
- Tela mostra `IP: 172.14.52.1` e `URL: http://AXIOS16E/`.
- LAN cabeada: DHCP ligado (mostra 0.0.0.0 = sem cabo/sem lease no momento).
- **Após a última atualização, acesso só funciona por `http://axios16e/`, não pelo IP**, em nenhum dispositivo. Hipóteses: (a) servidor checa o cabeçalho `Host`; (b) IP exibido difere do real (DNS da mesa resolve outro IP). Script `ferramentas/coleta-axios.ps1` testa ambas.
- Abas do APP: CH1-8, CH9-16, DIGI-FX, AUX1-8, DCA1-4, FADER, MEDIA, SYSTEM (SYSTEM: SCENE, COPY, MUTE GROUP, PHANTOM GROUP, SIGNAL).
- Limitação prática: no WiFi da mesa o usuário fica sem internet → coleta offline (script + HAR) ou usar modo Station / cabo LAN.

## CONFIRMADO via DevTools do usuário (2026-11-23)
- Web app servido pela mesa em `http://axios16e/`. Arquivos: `chunk-46b390b8.js`, `chunk-9b999f21.js`, `dom.js`, `js.js`, `detector.js`, `data:application/octet-stream` (provável WASM), ~9.7 MB.
  - Hipótese forte: é a mesma UI LVGL do APP.exe compilada para WebAssembly (Emscripten) → o codificador do protocolo está no WASM/JS.
- **Transporte: WebSocket `ws://axios16e:8088/`** — header `Origin: http://axios16e`, cliente pede `permessage-deflate`.
- **Mensagens binárias.** Tamanhos vistos: 7, 9, 17, 37, 69 B. Uplink (cliente→mesa) começa com 7 B (provável handshake/subscribe). 37/69 B a cada ~100 ms = provável meters.
- O script PS antigo falhou (`Resolve-DnsName` não aceita nome sem domínio; log com encoding misto) → substituído por `ferramentas/coleta-axios.js`.

## Ferramenta de coleta: `ferramentas/coleta-axios.js` (Node, só leitura)
- Conecta no IP mas envia `Host: axios16e` (contorna o "só funciona pelo nome").
- Baixa o app web recursivamente para `captura/node-<ts>/web/`.
- Cliente WS próprio, **sem** deflate → frames crus em `ws-mensagens.txt` (hex + timestamp). Marcadores digitados pelo usuário.
- Passivo: não envia o handshake de 7 B; se a mesa só transmitir após handshake, o log fica vazio → por isso pedir também o **HAR** do Chrome (tem os 2 sentidos).
- Testado contra mesa simulada local (OK).

## Hipótese principal
Mesa expõe servidor web + canal em tempo real (provável WebSocket) com mensagens texto. Se confirmado, um app no navegador pode falar **direto** com a mesa, sem ponte.

## Como confirmar (precisa da mesa ligada na rede)
1. Descobrir IP da mesa (tela de rede da mesa ou roteador).
2. Abrir `http://IP/` no Chrome → aparece interface?
3. DevTools (F12) → Network → filtro **WS** → mexer um fader → copiar frames.
4. Alternativa: Wireshark capturando APP.exe ↔ mesa enquanto mexe fader/mute.

## Status
- [ ] IP/porta confirmados
- [ ] Transporte confirmado (WS / UDP / TCP)
- [ ] Formato de mensagem fader/mute/meter documentado
