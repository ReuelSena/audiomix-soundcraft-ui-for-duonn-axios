# 01 — Descobertas técnicas

Fatos confirmados por inspeção dos binários (2026-11-23). Não especulação.

## Soundcraft UI24r (`ui24v3-v3.5/`)

| Item | Valor |
|---|---|
| Arquitetura UI | **Web app HTML5/JS** rodando em Chromium |
| Componentes | `100-system.img` (143 MB, Linux ext2), `200-mixer.img` (21 MB, ext2 — motor DSP/mixer), `300-xorg.img` (512 KB, servidor gráfico X11), `400-chrome.img` (199 MB, ext2 — navegador + UI web) |
| Kernel | `kernel.img` = Android bootimg (kernel @0x40008000, ramdisk @0x41000000) |
| Atualização | `update.sh` + `preupdate.sh` (POSIX shell); cada arquivo tem `.sig` (assinatura) |
| `target.id` | `soundcraft-ui24` |
| Plataforma | SoC ARM rodando Linux; UI é servida como página web local no Chromium |

**Implicação:** o "visual" da UI24r é HTML/CSS/JS. É editável em tese (montar ext2, editar web app), mas está noutra máquina/arquitetura — **não transferível** para a Axios.

## Duonn Axios 16E (`AXIOS 16 E/`)

| Item | Valor |
|---|---|
| Arquitetura UI | **LVGL** (Light Versatile Graphics Library — C, para microcontroladores) |
| Evidência | Caminhos de código no binário: `..\..\lvgl\src\core\lv_obj.c`, `lv_draw_*`, `lv_font_*`, widgets `lv_arc`, `lv_chart`, `lv_btnmatrix`, etc. |
| PDB (origem) | `F:\zebond\Project\axios16e\code\ui\platform\msvc\Release\ui.pdb` — fabricante/integrador aparenta ser "zebond" |
| Fonte UI | Alibaba PuHuiTi 2.0 (TTF) embutida no binário |
| `APP.exe` | 5.9 MB, PE32 i386 — **build de simulador/PC** da UI (LVGL roda no MSVC p/ desenvolvimento). NÃO é o firmware do device. |
| `DFUTool.exe` | 3.5 MB, PE32 i386, MFC, UI em chinês (YaHei). Flasher **via rede** (usa WS2_32, sem USB). Strings: "SP Package", "Open...", "Discover", "Device", "Update", "Status". NÃO contém rotinas de cripto (sem AES/SHA S-box) → envia o pacote como está; a decodificação acontece no equipamento. |

### Formato dos pacotes .SP1 / .SP6
- `.SP1` (315 KB) e `.SP6` (9.3 MB): **header de 256 bytes** (parece aleatório/assinatura) + corpo codificado.
- Corpo usa **apenas 16 valores de byte distintos** (fora 2 bytes isolados no início) → cada byte real está mapeado p/ um dos 16 símbolos. Forte indício de **codificação por nibble/substituição** (não compressão, não cripto forte).
- Sob a decodificação, o SP1 revela estrutura de **tabela de vetores ARM Cortex-M** (handler padrão repetido, offsets de 4 bytes) → SP1 = firmware do **microcontrolador** (provável MCU de controle/DSP), SP6 = aplicação maior (provável a UI/sistema).
- Índice de coincidência tem picos em múltiplos de 4 → alinhamento natural de 32 bits.
- A frequência dos 16 símbolos **varia conforme a posição mod 4** → o mapeamento pode depender da posição (cifra posicional simples) OU é só reflexo da estrutura ARM (little-endian: byte 0/1/2/3 de cada word têm distribuições diferentes). A segunda hipótese é a mais provável e mais simples.

**Numeração SP1/SP6:** o "1" e o "6" provavelmente indicam o alvo/slot de flash (ex.: SP1 = MCU, SP6 = aplicação principal), não versão.

## Conclusão de arquitetura
UI24r = **web app**. Axios = **LVGL compilado em C**. São paradigmas de UI incompatíveis.
Não existe caminho de "copiar o tema" ou "trocar o front-end". Replicar o visual = **reescrever a UI LVGL da Axios** imitando o *layout* da UI24r.
