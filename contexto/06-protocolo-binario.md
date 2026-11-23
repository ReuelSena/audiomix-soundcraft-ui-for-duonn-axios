# 06 — Protocolo binário da Axios (DECIFRADO)

Fonte: HAR do Chrome (3 sessões, 8.624 frames) + capturas passivas, 2026-11-23.
Implementação de referência: [ferramentas/axios-proto.js](../ferramentas/axios-proto.js) — round-trip validado em 100% dos frames.

## Transporte
- WebSocket `ws://axios16e:8088/`, frames **binários** (opcode 2).
- Mesa só responde pelo nome: mandar `Host: axios16e:8088` (pode conectar no IP 172.14.52.1 em modo AP).
- Cliente oficial = UI LVGL compilada para **WebAssembly** (Emscripten), servida em `http://axios16e/` (index.html único de 5,3 MB, WASM 3,8 MB embutido em base64). Mesmo código do APP.exe.
- `findmixer.local` → o JS redireciona para a porta 8080 (descoberta/cloud? não investigado).

## Frame
```
80 | LEN | CMD | payload ... | CRC_hi CRC_lo
```
- `LEN` = bytes após o LEN (CMD + payload + 2).
- **CRC-16/MODBUS** (poly 0x8005 refletido = 0xA001, init 0xFFFF) sobre `80..fim do payload`, gravado **big-endian**.
- Ex.: heartbeat `80 05 06 00 01 d3 04`; escrita `80 07 03 00 4c 04 69 46 dc`.

## Comandos
| CMD | Direção | Payload | Função |
|---|---|---|---|
| `06` READ | cliente→mesa | lista de IDs u16 | pede valores |
| `06` READ | mesa→cliente | pares ID u16 + valor u16 | resposta |
| `03` WRITE | cliente→mesa | ID u16 + valor u16 | altera parâmetro; **mesa ecoa o mesmo frame** |
| `25` NOTIFY | mesa→clientes | ID u16 + valor u16 | aviso de mudança feita por outro cliente/superfície |
| `2e` TICK | ambos | 1 byte contador | só no início da sessão: cliente envia 0x00, 0x01, 0x02… (~60 em ~2 s), mesa responde. Provável carga paginada de algo (nomes/cena). **Não é keepalive.** |
| `71` STATUS | mesa→cliente | 13 bytes | alterna 2 padrões (`00 06 01 1f ... 02 08` / `80 00...`) — provável status de mídia/rede |

## Sessão típica do cliente oficial
1. `READ [0x0001]` (keepalive — repetido continuamente; **cliente passivo caiu em ~10 s**). App oficial nunca fica >~100 ms sem enviar leitura. `mapear-axios.js` envia a cada 300 ms + reconecta sozinho (testado em mock; confirmar na mesa real).
2. `READ [0x0cda..0x0ce7]` — bloco de configuração inicial.
3. Polling de meters a cada ~70 ms (ver abaixo), conforme a tela visível.

## Mapa de IDs (parcial — completar com `ferramentas/mapear-axios.js`)
| ID | Valores vistos | Hipótese |
|---|---|---|
| `0x0001` | 0 | keepalive / status |
| `0x0002`–`0x0009`, `0x000e`, `0x0029`–`0x002f` | 2× int8 dB por valor (`0xb5` = −75 piso) | **meters** (16 IDs × 2 = 32 níveis) |
| `0x004c` | 0x0367–0x049a (871–1178) | um **fader** (provável escala dB×10+offset; confirmar) |
| `0x0088` | 0/1 | liga/desliga (mute?) |
| `0x0ce5` | 0/1 | liga/desliga (sessão 1) |
| `0x0cda`–`0x0ce7` | vários | configuração (lida no início) |

## Mapa CH1 CONFIRMADO (captura `captura/mapa-2026-11-23-14-10-39/`, print do app com CH1 = −21,7 dB)
| ID | Controle | Valores / observação |
|---|---|---|
| `0x004c` | **Fader CH1** | **valor = 1200 + 10×dB** (983 ⇒ −21,7 dB ✔ bate com a tela). 1200 = 0 dB, 1300 = +10 dB, 0 = −∞ |
| `0x004b` | **Pan CH1** | 24…172 (esq…dir); centro ainda não medido (provável ~98) |
| `0x004a` | **Mute CH1** | clique deixou vermelho (mutado) e a mesa mandou **0** ⇒ provável **0 = mutado, 1 = ativo** (visto só 1 clique; reconfirmar no 2º canal) |
| `0x0041` | **48V CH1** | 0/1; app abre diálogo de confirmação antes de ligar (diálogo é só UI, não gera tráfego) |
| `0x0057` + `0x0058` | **Solo CH1** (?) | ambos mudam juntos, valor 1200 nas duas — pode ser "nível de solo" e não on/off; confirmar |
## REGRA ENTRE CANAIS (confirmada CH1 × CH2, captura `mapa-2026-11-23-14-24-09`)
**ID(canal n, parâmetro) = BASE[parâmetro] + (n−1) × 62** — implementado em `chId()` de [axios-proto.js](../ferramentas/axios-proto.js).
| Parâmetro | Base (CH1) | Valor |
|---|---|---|
| hiz | `0x40` | 0/1 (sentido a confirmar) |
| 48V | `0x41` | 0/1 |
| gain | `0x48` | **dB direto** (27 = 27 dB; visto 0..63) |
| phase | `0x49` | **0 = invertido ("−"), 1 = normal ("+")** (confirmado: estado inicial "+", clique → "−" → valor 0) |
| mute | `0x4a` | **0 = MUTADO, 1 = ativo** (confirmado em CH1 e CH2) |
| pan | `0x4b` | 0…200 (CH2 visto 0..200; centro provável 100) |
| fader | `0x4c` | 1200 + 10×dB |
| send AUX1 | `0x4d` | **bit15 = PRE**, bits 0-14 = nível (mesma escala). POS=1200, PRE=0x84B0 |
| delay | `0x5c` | 0…400 (escala/unidade a confirmar) |
- Mute reconfirmado no HAR: cliente enviou `0x004a` 0→1→0→1 (mutar/desmutar) e `0x0088` 0→1.
- **Solo NÃO aparece como WRITE no HAR** (só mute/fader/`0x0ce5`). Solo fica laranja quando ativo. Pistas: solo pode ser comando local/outro CMD (o cliente enviou `04 04` 48×, não decifrado) ou o ID global `0x0ce5` (0/1, sessão 1 do HAR — perguntar ao usuário o que foi clicado).
- Delay: fim de curso = 400; display tem 1 casa decimal ("0.0ms") ⇒ provável 0,1 ms/unidade (400 = 40,0 ms). Confirmar lendo o valor máximo na tela.
- Sequência de sends provável: AUX1-8 = `0x4d..0x54`, FX1-2 = `0x55/0x56`, MAIN L/R = `0x57/0x58`. Os "solo" `0x57/0x58` (valor 1200) são **provavelmente os sends MAIN L/R** (no print estão no fundo à direita = 0 dB), não o solo. Solo real ainda não achado.
- Conexão: caiu ~3× em 7 min (ECONNRESET / EHOSTUNREACH) mesmo com heartbeat; reconexão automática funcionou em ~4–10 s. EHOSTUNREACH = PC perdeu o WiFi da mesa → preferir cabo/Station.

- A mesa repete o mesmo NOTIFY várias vezes (~5×); ignorar duplicatas.
- **Padrão provável entre canais:** IDs de CH1 = base `0x0041..0x0058`; CH2 deve estar num deslocamento fixo (medir com CH2).
- Nome do canal e abrir canal **não geraram NOTIFY/WRITE** → usam outro comando (o mapeador ignora CMD ≠ 03/25). Capturar com o HAR ou ampliar o mapeador.
- Ganho (GAIN 27 dB), cor, meters por canal: ainda não mapeados.

## Pendências
- Mapear IDs de todos os canais: fader, mute, solo, pan, gain, phantom, EQ, comp, gate, sends AUX/FX, DCA, main.
- Escala do fader → dB (ler valor mostrado no app em 3–4 posições).
- Quais IDs de meter correspondem a quais canais.
- Teste de escrita controlado (1 comando, canal sem som) para confirmar que um cliente externo pode escrever.
