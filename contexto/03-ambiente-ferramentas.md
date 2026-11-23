# 03 — Ambiente e ferramentas

## Máquina
- Windows 11 Pro, shell PowerShell (primário) + Bash (Git Bash).
- Working dir: `r:\Desenvolvimento\Reuel Sena Dev\projetos\audio-mix`

## Interpretadores
- **Python: AUSENTE** (stub da Microsoft Store; não usar).
- **Node.js: v22.22.3** — usar para scripts de análise binária.
- Bash coreutils: sim. `strings`, `objdump`, `file` via bash `file` existe; `strings`/`objdump` **ausentes** (usar scripts Node).

## Ferramentas de engenharia reversa
- Ausentes: objdump, gdb, radare2, ghidra, binwalk, 7z, gcc/clang, arm-none-eabi-*.
- Presentes: `unzip`, Java (JRE), **Docker Desktop**, **WSL** → podem instalar ferramentas se necessário.

## Scripts de análise criados (no scratchpad da sessão)
> Scratchpad é temporário. Se precisar manter, mover para `contexto/scripts/`.
- `hist.js` — histograma de bytes do corpo.
- `strings.js` — extrai strings ASCII + UTF-16LE de um PE.
- `crypto.js` — procura constantes de AES/SHA/CRC/zlib/etc.
- `sym.js` — rotula símbolos por frequência e imprime padrão.
- `ioc.js` — índice de coincidência por deslocamento.
- `posfreq.js` — frequência de símbolo por posição mod N.

## Observação
Soundcraft já instalado em `C:\Program Files\SoundCraft` (app de controle UI24 para PC, provavelmente).
REAPER instalado (DAW) — útil para testes de áudio.
