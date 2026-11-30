import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CMD, HEARTBEAT, chId, crc16modbus, decode, encode, faderToDb, dbToFader, write } from '../src/drivers/axios/proto.ts';

const fx = (n: number) => new URL(`./fixtures/har-ws-${n}.txt`, import.meta.url);

describe('HAR round-trip', () => {
  let total = 0;
  for (const n of [1, 2, 3]) {
    it(`har-ws-${n}`, () => {
      const lines = readFileSync(fx(n), 'utf8').split(/\r?\n/).filter((l) => l.trim());
      for (const line of lines) {
        const m = line.match(/(->|<-)\s+\d+B\s+((?:[0-9a-fA-F]{2}\s*)+)$/);
        expect(m, line).toBeTruthy();
        const bytes = Buffer.from(m![2]!.replace(/\s+/g, ''), 'hex');
        const d = decode(bytes, m![1] === '->');
        expect(d.ok, line).toBe(true);
        expect(crc16modbus(bytes, bytes.length - 2)).toBe(bytes.readUInt16BE(bytes.length - 2));
        expect(encode(d.cmd, d.raw).equals(bytes), line).toBe(true);
        total++;
      }
    });
  }
  it('total 8624', () => expect(total).toBe(8624));
});

describe('golden', () => {
  it('heartbeat', () => expect(HEARTBEAT.toString('hex')).toBe('8005060001d304'));
  it('write', () => expect(write(0x004c, 0x0469).toString('hex')).toBe('800703004c046946dc'));
  it('decode write', () => {
    const d = decode(write(0x4c, 0x469));
    expect(d.cmd).toBe(CMD.WRITE);
    expect(d.pairs).toEqual([{ id: 0x4c, value: 0x469 }]);
  });
});

describe('chId', () => {
  it('ids', () => {
    expect(chId(2, 'phantom')).toBe(0x7f);
    expect(chId(2, 'mute')).toBe(0x88);
    expect(chId(2, 'pan')).toBe(0x89);
    expect(chId(2, 'fader')).toBe(0x8a);
    expect(chId(16, 'fader')).toBe(0x3ee);
  });
});

describe('escalas', () => {
  it('fader', () => {
    expect(faderToDb(983)).toBeCloseTo(-21.7);
    expect(dbToFader(-21.7)).toBe(983);
    expect(faderToDb(0)).toBe(-Infinity);
    expect(dbToFader(-Infinity)).toBe(0);
    expect(faderToDb(1300)).toBe(10);
  });
});

import { decodeName, namePath } from '../src/drivers/axios/proto.ts';
describe('nomes (cmd 2e)', () => {
  it('decodifica resposta do HAR e mapeia caminhos', () => {
    const f = decode(Buffer.from('80042e00 '.replace(/ /g, '') + '', 'hex')); // só para garantir import
    expect(f.cmd).toBe(0x2e);
    const raw = Buffer.from([0x01, 0x4b, 0x49, 0x43, 0x4b]);
    expect(decodeName(raw)).toEqual({ idx: 1, text: 'KICK' });
    expect(decodeName(Buffer.from([0x06]))).toEqual({ idx: 6, text: '' });
    expect(namePath(0)).toBe('ch.1.name');
    expect(namePath(15)).toBe('ch.16.name');
    expect(namePath(29)).toBe('aux.2.name');
    expect(namePath(20)).toBeNull();
  });
});

import { nameWrite, namePathToIdx } from '../src/drivers/axios/proto.ts';
describe('escrita de nome (cmd 2f)', () => {
  it('reproduz o frame capturado no app web', () => {
    expect(nameWrite(0, 'TESTE NOME CH1').toString('hex')).toBe('80122f005445535445204e4f4d45204348318ea0');
    expect(namePathToIdx('ch.16.name')).toBe(15);
    expect(namePathToIdx('aux.2.name')).toBe(29);
    expect(namePathToIdx('ch.17.name')).toBeNull();
  });
});

import { sceneRecall, sceneSave, sceneRename } from '../src/drivers/axios/proto.ts';
describe('cenas (frames capturados)', () => {
  it('chamar 5, salvar 5, renomear 6 batem com o app web', () => {
    expect(sceneRecall(5).toString('hex')).toBe('80040105b6a9');
    expect(sceneSave(5).toString('hex')).toBe('8004110576a4');
    expect(sceneRename(6, 'Rename Cena 6').toString('hex')).toBe('8011100652656e616d652043656e6120369e99');
  });
});
