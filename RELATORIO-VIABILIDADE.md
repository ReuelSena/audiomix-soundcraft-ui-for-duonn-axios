# Relatório de Viabilidade
## Replicar o visual do Soundcraft UI24r na Duonn Axios 16E

**Data:** 2026-11-23 · **Escopo:** análise técnica, sem modificação de firmware · **Equipamento:** Duonn Axios 16E (uso próprio do autor).

---

## 1. Veredito em uma frase

**Transferir o visual da UI24r para a Axios é inviável; recriar um visual *parecido* na Axios é teoricamente possível mas de alto risco e provavelmente bloqueado** — depende de quebrar o formato do pacote e de não haver assinatura que impeça o re-empacotamento.

**Recomendação:** não avançar para modificação de firmware sem antes concluir a Fase 2 (quebra do formato) e **confirmar se o equipamento aceita um pacote re-empacotado**. Se houver assinatura, o projeto para aí.

---

## 2. Por que o "port" direto é impossível

As duas mesas usam tecnologias de interface **totalmente diferentes**:

| | Soundcraft UI24r | Duonn Axios 16E |
|---|---|---|
| Tecnologia da UI | **Web app** (HTML/CSS/JS) | **LVGL** (biblioteca gráfica em C) |
| Onde roda | Chromium, sobre Linux | Firmware embarcado (microcontrolador) |
| Tamanho/stack | ~360 MB de imagens Linux | Pacotes de alguns MB |
| Assets | Arquivos web editáveis | Compilados dentro do binário |

- O visual da UI24r é **uma página web**. Não existe navegador nem Linux na Axios para rodá-la.
- Não há "tema", "skin" ou "arquivo de layout" para copiar de uma para a outra.
- **Único caminho conceitual:** *reconstruir* a aparência (cores, disposição dos faders, telas) dentro da própria UI LVGL da Axios — ou seja, reescrever/editar a interface da Axios imitando a organização visual da UI24r.

---

## 3. O que já sabemos da Axios (fatos, não suposições)

- A UI é **LVGL** (confirmado por caminhos de código no binário).
- O fabricante/ODM aparenta ser **"zebond"** (caminho do PDB: `F:\zebond\Project\axios16e\...\ui.pdb`).
- `APP.exe` é um **simulador da UI para PC** (LVGL compilado em MSVC). Isso é ótimo: significa que existe um ambiente onde a UI pode ser visualizada/desenvolvida num computador — **podemos rodá-lo para mapear as telas atuais**.
- `DFUTool.exe` grava o firmware **pela rede** e **não contém criptografia** — ou seja, ele apenas envia o pacote; quem valida/decodifica é o equipamento.
- Os pacotes **.SP1** (controle/MCU) e **.SP6** (aplicação) têm **header de 256 bytes** + corpo **codificado** (substituição simples de ~16 símbolos, não é compressão nem cripto forte). O corpo decodificado parece código ARM real.

---

## 4. Os três bloqueios reais

1. **Assinatura / integridade (maior risco).**
   O header de 256 bytes tem cara de assinatura/hash. Se o equipamento **verificar assinatura**, qualquer pacote modificado é rejeitado — e o projeto é **impossível** sem a chave privada do fabricante. *Isto precisa ser testado antes de tudo.*

2. **Ausência do código-fonte.**
   Sem o fonte LVGL do fabricante, não dá para "recompilar" a UI. Sobraria só **patch binário** (trocar imagens/cores/strings dentro do SP6) — muito mais limitado e trabalhoso; mudar *layout* por patch binário é quase impraticável.

3. **Risco de brick.**
   Gravar firmware inválido pode inutilizar a mesa. Não há (ainda) método de recuperação confirmado. O DFUTool via rede *pode* oferecer recuperação, mas isso é incerto.

---

## 5. Caminhos possíveis (do mais seguro ao mais arriscado)

| # | Caminho | Esforço | Risco | Resultado |
|---|---|---|---|---|
| A | **Não mexer no firmware.** Usar o app de controle para PC/tablet (se a Axios tiver um) com visual melhor. | Baixo | Nenhum | Talvez resolva o incômodo sem risco |
| B | **Patch binário de assets** (cores, ícones, fontes dentro do SP6), *sem mudar layout*. | Alto | Alto | Cosmético apenas |
| C | **Reescrever a UI LVGL** (layout estilo UI24r) e re-empacotar. | Muito alto | Muito alto | O objetivo real — só se não houver assinatura e houver fonte/ferramentas |

> Caminho C (o que você quer) só é real se: (1) **não houver assinatura**, e (2) conseguirmos o projeto LVGL ou uma forma de recompilar. Ambos incertos hoje.

---

## 6. Próximos passos recomendados (Fase 2 — só com sua aprovação)

Ordem proposta, cada passo é um portão de decisão (go/no-go):

1. **Rodar o `APP.exe`** (simulador) para ver e documentar a UI atual da Axios — **risco zero**, muito informativo.
2. **Quebrar a codificação** do corpo SP1/SP6 (descobrir o mapa de 16 símbolos) e validar com um *round-trip* (decodificar → recodificar → bate igual).
3. **Analisar o header de 256B**: é assinatura? checksum? → responde se o Caminho C é possível.
4. **Teste decisivo de assinatura:** re-empacotar um SP **idêntico** e verificar se o equipamento aceita. Se rejeitar → projeto encerra no cosmético.
5. Só então decidir entre B e C, **com plano anti-brick definido antes de qualquer gravação**.

---

## 7. Validação paralela (opcional, risco zero)

Durante o desenvolvimento, posso gerar um **mockup HTML** do visual-alvo (layout tipo UI24r, com assets próprios — sem copiar material da Soundcraft) para você aprovar a direção visual **antes** de qualquer trabalho de firmware.

---

## 8. Decisões que preciso de você

1. Autoriza a **Fase 2** (engenharia reversa do formato, sem gravar nada no equipamento)?
2. Visual "**inspirado**" na UI24r (não cópia idêntica, assets próprios) é aceitável?
3. Quer que eu comece rodando o **simulador APP.exe** para mapear a UI atual?
4. Existe um **app de controle remoto** da Axios (celular/PC)? (Pode ser a solução mais fácil — Caminho A.)

---

*Nenhum firmware foi modificado nesta fase. Todos os binários originais permanecem intactos.*
