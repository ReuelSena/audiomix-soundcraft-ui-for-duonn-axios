# 04 — Glossário

| Termo | Significado |
|---|---|
| **SP1 / SP6** | Pacotes de firmware da Axios 16E. Número = slot/alvo de flash (SP1 ≈ MCU/controle; SP6 ≈ aplicação). Codificados (header 256B + corpo em substituição de 16 símbolos). |
| **LVGL** | Light Versatile Graphics Library — biblioteca gráfica em C para sistemas embarcados/microcontroladores. É o que desenha a UI da Axios. |
| **DFU** | Device Firmware Update — processo de gravar firmware. `DFUTool.exe` faz isso via rede. |
| **DFUTool.exe** | Flasher do fabricante (Duonn/zebond), MFC em chinês, envia o pacote SP pela rede ao equipamento. |
| **APP.exe** | Build de simulador PC da UI LVGL (compilada em MSVC). Serve para desenvolver/visualizar a UI num PC, não é o firmware do device. |
| **ext2** | Sistema de arquivos Linux. As `.img` da UI24r são partições ext2 montáveis. |
| **Android bootimg** | Formato do `kernel.img` da UI24r (kernel + ramdisk). |
| **.sig** | Arquivo de assinatura digital que acompanha cada imagem da UI24r. Garante integridade/autenticidade. |
| **UI24r** | Mixer digital Soundcraft; UI é web app em Chromium sobre Linux. |
| **Axios 16E** | Mixer digital Duonn; UI é LVGL embarcada. Equipamento do usuário. |
| **zebond** | Nome que aparece no caminho do PDB do APP.exe — provável desenvolvedor/ODM da Axios. |
| **Brick** | Equipamento inutilizado por firmware corrompido. Risco principal de qualquer modificação. |
| **IOC** | Índice de coincidência — métrica para detectar periodicidade em cifras. |
