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
- **Sends (confirmado S4, 2026-11-26, dump-2026-11-26-01-43-17):** AUX1-8 = `0x4d..0x54`, MAIN L/R = `0x55/0x56` (send do canal ao Main), FX1/FX2 = `0x59/0x5a`. `0x57/0x58/0x5b` ainda sem função conhecida (solo real ainda não achado). Valor: `1200+10×dB` (0 = −∞); bit15 = PRE (0x844c = −10 dB PRE). Todos os sends nascem em 0 (−∞), exceto Main L/R que nasce em 1200 (0 dB).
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

## EQ paramétrico por canal (F1/S1, 2026-11-25, mesa em 192.168.0.12)
Bloco EQ do canal n: IDs absolutos da tabela abaixo (CH1) + (n-1)×62. **Correção:** `0x5e..0x63` é o COMP (não EQ); o EQ começa em `0x64` (bypass). Offsets "+N" abaixo são relativos a 0x5e. Confirmado cruzando snapshot com print da tela (CH1) e conferindo CH2/CH3 (mesmos offsets, valores default).

| Offset (CH1 ID) | Valor CH1 | Tela | Decodificação |
|---|---|---|---|
| +8 (0x66) | 20 | HP filtro/slope | código do filtro HP (Butterworth 24 dB = 20?) — **confirmar** |
| +9 (0x67) | 0x8161 | HP 35,3 Hz | bit15 = flag (ligado?) · `(v & 0x7fff)/10` Hz |
| +10 (0x68) | 21 | LP filtro/slope | código do filtro LP — **confirmar** |
| +11 (0x69) | 12480 | LP 12,5 kHz | Hz direto (12480 → exibido 12,5k) |
| +12 (0x6a) | 7 | LOW tipo | tipo da banda (7 nas 4 bandas) — **confirmar** |
| +13 (0x6b) | 0x8206 (33286) | LOW 51,8 Hz | bit15 flag · `(v & 0x7fff)/10` Hz |
| +14 (0x6c) | 506 | LOW +0,6 dB | `(v−500)/10` dB |
| +15 (0x6d) | 100 | LOW Q 1,00 | `v/100` |
| +16..19 (0x6e..0x71) | 7, 427, 558, 100 | L MID 427 Hz, +5,8 dB, Q 1,00 | tipo · Hz direto · gain · Q |
| +20..23 (0x72..0x75) | 7, 3135, 451, 100 | H MID 3,13 kHz, −4,9 dB, Q 1,00 | idem |
| +24..27 (0x76..0x79) | 7, 12178, 549, 100 | HIGH 12,2 kHz, +4,9 dB, Q 1,00 | idem |
| +28..31 (0x7a..0x7d) | 7, 20000, 500, 100 | (sem controle na tela) | possível 5ª banda/reserva |

- Freq das bandas: LOW usa décimos de Hz com bit15 (0x6b); L MID/H MID/HIGH em Hz direto. HP também em décimos com bit15.
- Pendente de captura: BYPASS (`0x64`/`0x65`, valores 1/1?), RESET, tipo de filtro (Butterworth/…), slope (24 dB), Q mín/máx, faixas de freq.

### EQ — confirmado na sessão 2 (captura/dump-2026-11-26-01-19-30)
- **BYPASS** = `base+6` (CH1 `0x64`): `1` = EQ ativo, `0` = BYPASS ligado.
- **RESET** não tem ID próprio: grava os defaults (HP freq `0x80c4`=19,6 Hz = "OFF", filtro HP=20, bandas 80/400/2500/12000, 0 dB, Q 1,00).
- **Filtro+slope HP** (`base+8`, CH1 `0x66`) e **LP** (`base+10`, CH1 `0x68`) = um código só:

| Filtro | slope | HP | LP |
|---|---|---|---|
| Butterworth | 12 dB | 10 | 9 |
| Butterworth | 24 dB | 20 | 21 |
| Bessel | 24 dB | 22 | 23 |
| Linkwitz-Riley | 24 dB | 24 | 25 |

  Padrão: HP/LP 24 dB = 20/21 + 2 por tipo (Bessel +2, LR +4). 12 dB só visto com Butterworth (10/9). Bessel/LR em 12 dB e 6/18 dB: não testados.
- HP/LP "OFF" na tela = frequência no mínimo/máximo padrão (HP 19,6 Hz, LP ~20,6 kHz), não há flag de ligado. O bit15 nas freqs (`0x8000|décimos de Hz`) **não** é "ligado" (aparece no default também) — tratar só como modo "décimos de Hz".

## Gate e Comp por canal (F1/S2, 2026-11-26) — IDs do CH1, +62 por canal
Confirmado por diff (captura/dump-2026-11-26-01-27-28 + snapshot completo). Obs.: o dump rodou em 0x50-0xd0, então o Gate (0x42-0x47) só foi achado comparando snapshots completos.

**Comp** (`0x5d..0x63`)
| ID | Param | Decodificação |
|---|---|---|
| 0x5d | ON | 1 = ligado, 0 = desligado |
| 0x5e | Ratio | `v/100` (100 = 1:1, 250 = 1:2.5) |
| 0x5f | Attack | `v/10` ms (100 = 10,0 ms; 2293 = 229,3 ms) |
| 0x60 | Release | `v/10` ms (5000 = 500 ms; 19461 = 1946 ms) |
| 0x61 | Threshold | `-((v & 0x7fff)/10)` dB (0 = 0,0 dB; 0x8154 = −34,0 dB) — bit15 provavelmente = sinal/modo décimos |
| 0x62 | ? | sempre 0 (não mexido; talvez knee) |
| 0x63 | Gain (makeup) | `(v−1200)/10` dB (1249 = +4,9 dB) |
- RESET = grava defaults (ratio 100, attack 100, release 5000, thr 0, gain 1200).

**Gate** (`0x42..0x47`)
| ID | Param | Decodificação |
|---|---|---|
| 0x42 | ON | 1 = ligado, 0 = desligado (confirmado) |
| 0x43 | Threshold | `−v` dB (80 = −80 dB, 20 = −20 dB) |
| 0x44 | ? | 128 constante (talvez range/depth) — confirmar |
| 0x45 | Attack | ms direto (3 → 95) |
| 0x46 | Decay | multiplicador `x` direto (2 → 16 = "x16") |
| 0x47 | Hold | ms direto (0 → 804) |
- Confirmado (dump-2026-11-26-01-39-31): ON em 0x42; threshold −60 → 60; decay x4 → 4; hold 98 ms → 98; RESET = threshold 80, attack 3, decay 2, hold 0. Pendente: 0x44 (128 fixo, nunca mudou).

## AUX masters (F1/S4 rodada 2, 2026-11-26) — por diff de snapshots completos
- **Fader master AUX n** = `0x68c + (n−1)×109` (AUX1 `0x68c`, AUX2 `0x6f9`, … AUX8 `0x987`). Escala `1200+10×dB` (0 = −∞); AUX novos nascem em 0 (−∞).
- **Mute AUX n** = fader + 2 (AUX1 `0x68e`): 0 = mutado, 1 = ativo.
- **Stride 109** (cada AUX tem strip completa: comp em `0x692..0x697` no AUX1 — ordem on/ratio/attack/release/thr/gain —, EQ a partir de `0x69c`). Não confirmado AUX a AUX além de fader/mute.
- **Hipótese:** `0x9f4` (stride seguinte, valor 1200 = 0 dB) = strip do **MAIN**. Confirmar.
- `0x68d` (valor 1, fader+1) e `0x68f` (0, fader+3) sem função conhecida (pan/solo?).
- Nome do AUX: não achado em registrador (provavelmente texto, fora do modelo u16) — pendente.

### MAIN (S4/Main, 2026-11-26)
- **Fader Main L** = `0x09f4` (confirmado: −10 dB → 1100). **Main R** = `0x0a61` (= L + 109, ainda 1200; só L mudou, então o link L&R estava desligado no momento).
- Mute Main = fader + 2 (por analogia aos AUX; não testado).
- Próximo ID de strip (`0x0ace`) tem outro padrão (100, 1200, 0, 0) — sem função conhecida.
- **Confirmado (snapshot com link+fader −5+mute):** mute Main L = `0x09f6`, Main R = `0x0a63` (0 = mutado). Com LINK ligado, o fader R acompanha o L (ambos 1150 = −5 dB) e o mute vale para os dois. **LINK L&R do Main = `0x0bf0`** (16 = ligado, 0 = desligado) — confirmado isolando.

## SOLO por canal (S9, 2026-11-26) — confirmado
- Solo do canal n = par `0x57`/`0x58` (+62 por canal): **1200 (0 dB) = solo ligado, 0 = desligado**. Os dois mudam juntos (provável envio ao bus de solo L/R).
- Ler solo = `0x57 !== 0`. Escrever: gravar 1200 nos dois IDs (ligar) ou 0 (desligar) — **testar escrita antes de liberar**.

## DCA (S6, 2026-11-26)
- DCA da mesa não tem mute: só **ON/OFF** (tela: botão OFF/ON sob o EDIT).
- **DCA1 fader** = `0x0bcc` (`1200+10×dB`; 1100 = −10 dB). **DCA1 ON** = `0x0bcb` (fader−1): 1 = ON, 0 = OFF.
- **Stride 9**: DCA n fader = `0x0bcc + 9×(n−1)` (DCA2 = `0x0bd5` confirmado), ON = fader−1. Cada DCA tem 7 palavras após o fader (todas 0), possível máscara de atribuição de canais — pendente.
- **Atribuição de canais** = máscara de bits em `fader+3` (DCA1 `0x0bcf`): bit0 = CH1, bit1 = CH2 … (CH1 → 1, CH1+CH2 → 3). Para DCA n: `0x0bcf + 9×(n−1)`. Bits dos CH3-16 por analogia (não testado). Palavras restantes (fader+1,+2,+4..+7) sem função conhecida.

## Mute groups (S6, 2026-11-26)
- **Estado do mute group** = `0x0bf1` (ao lado do LINK do Main `0x0bf0`): grupo 1 ligado → 1. Provável máscara de bits (bit n−1 = grupo n) — confirmar com o grupo 2.
- **Membros do grupo** (máscara de canais, bit0 = CH1): grupo 1 = `0x0bf2` (CH1 → 1), grupo 2 = `0x0bf7` (CH1 → 1) → **stride 5** (`0x0bf2 + 5×(g−1)`). As palavras entre eles (`0x0bf3..0x0bf6`) sem função conhecida (talvez AUX/DCA/outras máscaras).
- **Estado do grupo g** = `0x0bf1 + 5×(g−1)` (grupo 2 = `0x0bf6` confirmado; 1 = mutado). Membros = estado+1. Ao mutar o grupo com o CH1 já atribuído, o mute do canal (`0x4a`) também foi a 0 (a mesa propaga ao alternar o grupo). Atribuir um canal a um grupo JÁ mutado não alterou o `0x4a`.

## FX (S5, 2026-11-26)
- **Tipo do FX1** = `0x0b7b`: 1..16 na ordem da tela (1 REVERB HALL, 2 REVERB ROOM, 3 REVERB PLATE, 4 REVERB VOCAL1, 5 REVERB VOCAL2, 6 VOCAL ECHO1, 7 VOCAL ECHO2, 8 DELAY1, 9 DELAY2, 10 MOD.DELAY, 11 REVERB GATE, 12 PITCH CHANGE, 13 CHORUS, 14 PHASER, 15 FLANGE, 16 TREMOLO). Trocar o tipo zera `0x0b7c` (30 → 0): parâmetros do bloco são reescritos com o tipo.
- Bloco FX1 provável `0x0b7b..0x0b87` (tipo + parâmetros); **FX2 provável em `0x0ba8`** (valor 17, stride 45) — a confirmar.
- Espelhos de "FX em edição" (não escrever): `0x0c19` (tipo), `0x0cec`/`0x0ced` (parâmetros).
- Pendente: parâmetros por tipo (nome, escala, faixa), retorno fader/mute do FX1/FX2, confirmar FX2.
- **REVERB ROOM (tipo 2):** parâmetro 1 PREDELAY = `0x0b7c` (0 ms, ms direto); parâmetro 2 DURATION = `0x0b7d` = `v/10` s (40 = 4,0 s; default 78 = 7,8 s). Regra: parâmetro k do FX1 = `0x0b7b + k`; semântica/escala depende do tipo.
- **Fader do FX1 (retorno)** = `0x0b53` (`1200+10×dB`; 1100 = −10 dB). **Mute FX1** = `0x0b54` (fader+1; 0 = mutado, 1 = ativo). Atenção: diferente dos canais/AUX/Main (mute = fader+2). FX2 e solo do FX: pendentes.
- **FX2** (stride 45 confirmado): fader `0x0b80` (= 0x0b53 + 45; 1100 = −10 dB), mute provável `0x0b81`, tipo provável `0x0ba8` (valor 17 no estado atual — a lista do FX2 pode usar outra numeração, ex. 17..32; conferir na tela), parâmetros `0x0ba8 + k`.
- Pendente FX: tipo/parâmetros do FX2, escalas dos demais tipos de efeito, mute FX2 (não testado).

## Cenas (S8, 2026-11-26) — resultado negativo
- Salvar cena 1 e cena 2 **não alterou nenhum registrador** em 0x0000–0x0fff (só o ruído `0x33`/`0xce0`). 0x1000–0x2fff respondem tudo 0.
- Conclusão: o "número da cena atual" e o salvar/chamar cena não são registradores u16 legíveis por READ. Provável comando próprio do protocolo (cmds `04`, `2e`, `71` ainda sem decifrar) ou texto `CMD=SCENE...`.
- Próximo passo: capturar o tráfego do app oficial (HAR/`mapear-axios.js`) ao salvar/chamar cena, olhando frames que NÃO são READ/WRITE/NOTIFY.

## Cmds `2e`, `04`, `71` — análise offline dos HAR (2026-11-30)
- **`2e` = NOMES.** Cliente envia `2e <idx>` (idx 0x00–0x3b, 60 pedidos no início da sessão); a mesa responde `2e <idx> <texto latin-1>`. Resposta só com o índice (sem texto) = nome vazio. Sem frame de nome por canal no estado (por isso nomes nunca apareciam em READ/NOTIFY).
  - idx 0–15 = CH1–CH16 (HAR: `HH/SNARE, KICK, OVER DRUM, TONS, FRANCISCO, VALTER, "", OVER PERC, BASS, GUITAR MARCINHO, KEY ELIEL, KEY CHICÃO, GUITAR 2 MARCELO, "", "", ""`).
  - idx 29 = `AUX2` (único nome fora dos canais). Hipótese: idx 28 = AUX1 … 35 = AUX8; 16–27 e 36–59 (FX, DCA, mute groups, Main?) a confirmar.
  - Respostas chegam fora de ordem e fora do passo do pedido (a mesa agrupa); casar por idx, nunca por ordem.
  - Limite de tamanho do nome e **frame de escrita de nome**: não capturado (HAR só tem leitura) → precisa de captura com a mesa (renomear um canal).
- **`04`**: cliente envia `04 <n>` com n = 01..10 (hex, 16 valores) logo após o início; a mesa ecoa o mesmo frame, sem dados. Sem payload útil visto; provável handshake/paginação (cores? 16 = uma por canal?). Não é solo. **Hipótese de cores por canal a testar:** mudar a cor de CH1 na mesa e capturar frames `04`/`2e`.
- **`71`**: mesa→cliente, 13 bytes, alterna `00 06 01 1f 00 00 00 00 00 00 02 08` e `80 00…00`. Periódico (~0,5 s), independente de ações → status/heartbeat da mesa. Ignorar.

### Validação ao vivo (2026-11-30, mesa em 192.168.0.16 — o IP mudou, usar `axios16e`)
- `2e <idx>` confirmado: CH1 renomeado para TESTE pelo app Windows → idx 0 = "TESTE". Mesa estava com todos os nomes vazios antes.
- Rename feito por **outro cliente** gera push `2e 00 <texto>` mesa→clientes (visto como `80 0a 2e 00 TESTE2`).
- **Cor**: mudar a cor do CH1 para azul gerou NOTIFY `0x0c96 = 6`. Falta stride por canal e tabela de cores (capturar mais cores e CH2).
- **Escrever nome**: enviar `2e 00 <texto>` do cliente **não alterou** o nome (sem eco). O app oficial deve usar outro frame (suspeita: cmd `39`, protocolo texto `CHAVE=VALOR`, ex. `DEVNAME=`, `CMD=SCENEKEYLOCK`). Precisa de captura dos frames **cliente→mesa** (DevTools → Network → WS do app web em http://axios16e, ao renomear).

### Captura do app web (har-ws-4, 2026-11-30) — decifrado
- **Escrever nome: cmd `2f`** `2f <idx> <texto latin-1>` (ex.: `80 12 2f 00 "TESTE NOME CH1" 8e a0`); a mesa ecoa o frame e envia `2e <idx> <texto>` como push aos outros clientes. Implementado: `nameWrite`/`namePathToIdx` em proto.ts, `set('ch.N.name')` no driver. Limite de tamanho não medido (usamos 16).
- **Cor do canal: WRITE em `0x0c96 + (n−1)`** (stride 1; CH2 = 0x0c97), valor = índice de cor. Observado: CH1 → 1, 3, 6 (azul), 7, 9; CH2 → 4. Tabela índice→cor a confirmar com o usuário.
- Cmd `39` = texto `CHAVE=VALOR` (`LAYER=`, `DEVNAME=AXIOS16E`, `CMD=SCENEKEYLOCK`), só leitura de config no início; não é o rename.
- **Tabela de cores (har-ws-5, cliques em ordem de leitura do seletor)**: 0=CLR; 1 azul, 2 violeta, 3 ciano, 4 oliva, 5 verde, 6 azul-claro, 7 roxo, 8 amarelo, 9 vermelho, 10 salmão, 11 magenta, 12 laranja. Leitura ao vivo: 0x0c96..0x0ca5 (CH1–16) confirmada. Implementado como `ch.N.color` (hex) em params.ts.

### Cenas (har-ws-6, 2026-11-30) — decifrado
Frames curtos, o cliente envia e a mesa **ecoa** o mesmo frame (como WRITE):
- **Chamar cena N**: cmd `01`, payload `<N>` (1-based). Ex.: `80 04 01 05 b6 a9` = chamar cena 5.
- **Salvar cena N**: cmd `11`, payload `<N>`. Ex.: `80 04 11 05 76 a4` = salvar na cena 5.
- **Renomear cena N**: cmd `10`, payload `<N> <texto latin-1>`. Ex.: `80 11 10 06 "Rename Cena 6"`.
- Não há registrador de "cena atual" nem lista de nomes de cenas nos 60 índices do cmd `2e` (nomes de cena **não** aparecem ali). Mandar `10 <N>` sem texto é ecoado sem texto — **não usar para ler** (pode ter apagado o nome da cena 6 no teste).
- Nomes de cenas: leitura ainda desconhecida (app web não mostrou lista na captura). Possível via cmd `39` texto (`CMD=SCENE...`) — a investigar.
- Nome do CH15 = "REUEL" (idx 0x0e) confirmado na mesa.

## Meters (2026-11-30, validado na mesa com música no DIGI)
- Cada u16 = 2 níveis int8 dB (byte alto, byte baixo); piso -75. O cliente oficial pola 0x02-0x09, 0x0e, 0x29-0x2f.
- **Confirmado:** DIGI = `0x000e` (L alto / R baixo); Main L/R = `0x002f` (modula mesmo com Main mutado; depende do potenciômetro físico de saída). `0x001b` e `0x0028` repetem o nível do Main (não usados).
- **Hipótese (não validada):** CH1-16 = `0x02..0x09` (alto depois baixo); FX1, FX2, A1-A8 = `0x29..0x2d`; `0x2e` sem função conhecida.
- **Pendente:** sinal real em CH1/CH2/CH9 e num AUX (DIGI → send AUX1) para confirmar. Varredura: `scratchpad/scan.js` (ignora 1,5 s iniciais, pois IDs não-meter respondem 0).

## Link de canais (2026-11-30, capturado ao vivo)
- **`0xbef` = máscara de pares linkados** (bit0 = CH1&2, bit1 = CH3&4; pares 3-8 = bits 2-7 por hipótese). Escrever `0xbef` liga/desliga (testado: 0 desliga, 3 liga os dois pares).
- Ao ligar, o app oficial escreve o pan do par: ímpar = 0 (L), par = 200 (R); ao desligar, ambos 100. **A mesa não mexe no pan** (escrever só `0xbef` deixa 0/200) — o app do projeto faz o mesmo (ChannelMenu → LINK/UNLINK).
- Ao ligar, a mesa/cliente também envia uma rajada com o bloco inteiro do canal par (cópia dos ajustes do ímpar). Não confirmado quem copia; a ponte só escreve `0xbef`.
- Params: `link.1`..`link.8` (bit do par). UI: menu de canal (pressão longa) → "LINK CH 1&2".

## Efeitos FX — parâmetros por tipo (2026-11-30, prints do app Duonn + leitura do bloco do FX1)
- Só **2 registradores** mudam de significado por tipo: `0xb7c` (p1) e `0xb7d` (p2) (+45 no FX2). O resto do bloco `0xb7b..0xb9a` não muda ao trocar de tipo. Params no driver: `fx.N.p1`/`fx.N.p2` (crus, tentative); rótulos/escala em `FX_PARAMS` (shared/model.ts).
- Tipos 1-5 reverbs: p1 PREDELAY ms (cru=ms), p2 DURATION s (cru/10). Padrões: HALL 30/78, ROOM 0/40, PLATE 8/80, VOCAL1 e VOCAL2 0/78.
- Tipos 6-10 (VOCAL ECHO1/2, DELAY1/2, MOD.DELAY): p1 ECHO DELAY ms (**cru×5**; 30 = 150 ms), p2 ECHO REPEAT % (cru). Botão TAP é da UI (não visto tráfego).
- Tipo 11 REVERB GATE: p1 = 78 (7,8 s, cru/10), p2 = 50 %; a tela do Duonn rotula os dois "ECHO DELAY" (provável erro do app); rótulos GATE TIME/GATE DEPTH são nossos.
- Tipo 12 PITCH CHANGE: SLOPE (35) e DEPTH % (50). Tipos 13 CHORUS (25 Hz), 14 PHASER, 15 FLANGE, 16 TREMOLO (35 Hz): FREQUENCY Hz (cru) e DEPTH % (50).
- **Não medido:** faixas máximas de cada parâmetro e escala fora do padrão (só os padrões de cada tipo foram vistos); mute/tipo do FX2.
