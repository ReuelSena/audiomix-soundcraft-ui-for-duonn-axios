# Ferramentas Axios 16E (somente leitura)

Rodar no PC **conectado ao WiFi da mesa**. Nunca escrevem na mesa.

## Ferramentas
- `dump-axios.js` — tira "fotos" de todos os IDs e mostra **o que mudou** entre elas. Acha IDs mesmo sem aviso da mesa. **Use esta primeiro.**
- `mapear-axios.js` — mostra ao vivo os avisos (NOTIFY) da mesa e grava frames de outros tipos.
- `mock-axios.js` — mesa FALSA para testar sem a mesa (`node ferramentas/mock-axios.js`, depois use `--ip 127.0.0.1`).

## Sessão de mapeamento (passo a passo)
1. Conecte o PC no WiFi da mesa.
2. Abra um terminal na pasta do projeto.
3. Rode: `node ferramentas/dump-axios.js`
4. Espere o snapshot inicial (1 a 2 min). Não mexa em nada.
5. No app oficial (celular/outra aba), mexa em **UM** controle só.
6. No terminal, digite um rótulo (ex: `ch3 mute`) + Enter.
7. Veja a tabela `ID | antes | depois`. Esse é o ID do controle.
8. Repita 5–7 para outro controle.
9. Digite `sair` para terminar.

Resultados em `captura/dump-<data>/`: `snap-NN-*.json`, `diffs.txt`, `notify.txt`, `faltando.txt`.

## Opções do dump
- `--ip 172.14.52.1` — IP da mesa (padrão: tenta `axios16e`, senão 172.14.52.1)
- `--from 0x0000 --to 0x0FFF` — faixa de IDs
- `--chunk 30` — IDs por pedido (máx. 30)
- `--quick` — após a 1ª foto, relê só IDs que já mudaram (digite `completo` p/ foto inteira)
- `--todos` — mostra também os meters no diff
- `--port 8088` — porta (só para testes)

## Mapear ao vivo
- `node ferramentas/mapear-axios.js`
- Digite rótulo + Enter ANTES de mexer; `sair` termina.
- Saída: `captura/mapa-<data>/eventos.txt` e `mapa.json`.

## Se a conexão cair
- Reconecta sozinho em ~2 s. Prefira cabo/modo Station se o WiFi cair muito.
