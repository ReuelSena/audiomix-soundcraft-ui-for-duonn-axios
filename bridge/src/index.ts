// Entrada CLI da ponte: npm run start:mock | start:axios
import { networkInterfaces } from 'node:os';
import { parseArgs } from 'node:util';
import { createBridgeServer } from './server.ts';
import { MockDriver } from './drivers/mock/driver.ts';
import type { MixerDriver } from './drivers/types.ts';

const { values } = parseArgs({
  options: {
    driver: { type: 'string' },
    port: { type: 'string' },
    'mixer-ip': { type: 'string' },
    write: { type: 'boolean', default: false },
    static: { type: 'string' },
  },
  strict: false,
});

const driverName = String(values.driver ?? process.env.BRIDGE_DRIVER ?? 'mock');
const port = Number(values.port ?? process.env.PORT ?? 8000);
const mixerIp = (values['mixer-ip'] as string | undefined) ?? process.env.MIXER_IP;
const write = !!values.write || process.env.BRIDGE_WRITE === '1';

async function makeDriver(): Promise<MixerDriver> {
  if (driverName === 'mock') return new MockDriver();
  if (driverName === 'axios') {
    if (!mixerIp) {
      console.error('Erro: --mixer-ip (ou MIXER_IP) é obrigatório com --driver axios');
      process.exit(1);
    }
    const path = './drivers/axios/driver.ts';
    let mod: { AxiosDriver: new (o: { ip: string; port: number }) => MixerDriver };
    try {
      mod = await import(/* @vite-ignore */ path);
    } catch (e) {
      console.error(`Erro: não foi possível carregar ${path} (driver Axios ainda não disponível?)`);
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    }
    return new mod.AxiosDriver({ ip: mixerIp, port: 8088 });
  }
  console.error(`Driver desconhecido: ${driverName} (use mock ou axios)`);
  process.exit(1);
}

const driver = await makeDriver();
const bridge = await createBridgeServer({
  driver, port, writeEnabled: write, staticDir: values.static as string | undefined,
});

console.log(`Ponte iniciada: driver ${driver.name}, escrita ${write ? 'LIGADA' : 'somente-leitura'}`);
// Ordena endereços: rede real primeiro (WiFi/Ethernet), adaptadores virtuais (WSL, Hyper-V, Docker, VPN) por último.
// O QR code usa o primeiro — é o que o tablet vai abrir.
const VIRTUAL = /vEthernet|WSL|Hyper-V|Docker|VirtualBox|VMware|Loopback|Tailscale|ZeroTier|Bluetooth/i;
const rank = (name: string, ip: string) =>
  (VIRTUAL.test(name) ? 100 : 0) + (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 5 : 3);
const found: { ip: string; r: number }[] = [];
for (const [name, list] of Object.entries(networkInterfaces())) {
  for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) found.push({ ip: a.address, r: rank(name, a.address) });
}
const urls = found.sort((a, b) => a.r - b.r).map((f) => `http://${f.ip}:${bridge.port}`);
console.log(`Local:  http://localhost:${bridge.port}`);
for (const u of urls) console.log(`Rede:   ${u}`);
if (urls[0]) {
  try {
    const name = 'qrcode-terminal';
    const qr = (await import(/* @vite-ignore */ name)) as { default: { generate(t: string, o: { small: boolean }): void } };
    qr.default.generate(urls[0], { small: true });
  } catch { /* QR é opcional */ }
}

let closing = false;
const shutdown = async () => {
  if (closing) return;
  closing = true;
  console.log('\nEncerrando...');
  await bridge.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
