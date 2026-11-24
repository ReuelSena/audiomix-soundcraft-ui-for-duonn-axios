import { useState } from 'react';
import { P } from '@axm/shared';
import { Btn } from '../components/Btn.tsx';
import { store, useCaps } from '../state/store.ts';
import type { View } from './TopBar.tsx';

type Tab = 'BANKS' | 'PLAYER' | 'FUNCTIONS';

/** Rola a fileira de canais (BANKS: START/END/</>). */
function bank(dir: 'start' | 'end' | -1 | 1) {
  const el = document.querySelector<HTMLElement>('.strips');
  if (!el) return;
  const page = Math.max(112, Math.floor(el.clientWidth / 112) * 112);
  const left = dir === 'start' ? 0 : dir === 'end' ? el.scrollWidth : el.scrollLeft + dir * page;
  el.scrollTo({ left, behavior: 'smooth' });
}

function clearAll(what: 'solo' | 'mute') {
  const n = store.caps?.channels ?? 0;
  if (what === 'mute' && !window.confirm('Desmutar TODOS os canais?')) return;
  if (!store.canWrite()) return;
  for (let i = 1; i <= n; i++) if (store.state[P.ch(i, what)] === true) store.set(P.ch(i, what), false);
}

/** Painel azul à direita (BANKS / PLAYER / FUNCTIONS). O que a Axios ainda não suporta fica desabilitado. */
export function RightPanel({ onView }: { onView: (v: View) => void }) {
  const [tab, setTab] = useState<Tab>('BANKS');
  const caps = useCaps();
  const groups = Math.max(4, caps?.muteGroups ?? 4);
  const views = ['Main', 'VOX', 'Custom', 'VIEW 4', 'VIEW 5', 'VIEW 6'];
  return (
    <aside className="rp">
      <div className="rp-tabs" role="tablist">
        {(['BANKS', 'PLAYER', 'FUNCTIONS'] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === tab} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'BANKS' ? (
        <div className="rp-body">
          <Btn className="rp-cl b-start" off="CL_BTN_OFF.png" onClick={() => bank('start')}>START</Btn>
          <Btn className="rp-cl b-end" off="CL_BTN_OFF.png" onClick={() => bank('end')}>END</Btn>
          <Btn className="rp-cl b-prev" off="CL_BTN_OFF.png" onClick={() => bank(-1)}>&lt;</Btn>
          <Btn className="rp-cl b-next" off="CL_BTN_OFF.png" onClick={() => bank(1)}>&gt;</Btn>
          <h4 className="rp-h h-groups"><span>GROUPS</span></h4>
          {views.map((v, i) => (
            <Btn key={v} className={'rp-g l' + (i < 3 ? ' teal' : '')} off="SO-M-BTN-OFF.png" style={{ top: 162 + i * 40 }} disabled title="Grupos de visualização (aguardando mapeamento)">
              {v}
            </Btn>
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <Btn key={i} className="rp-g r" off="SO-M-BTN-OFF.png" style={{ top: 162 + i * 40 }} disabled title={i < groups ? 'Mute group (aguardando mapeamento)' : 'Indisponível'}>
              MUTE {i + 1}
            </Btn>
          ))}
          <i className="rp-sep" />
          <Btn className="rp-f f1 l" off="SO-M-BTN-OFF.png" disabled title="Indisponível">MUTE FX</Btn>
          <Btn className="rp-f f1 r" off="SO-M-BTN-OFF.png" disabled title="Indisponível">TAP TEMPO</Btn>
          <Btn className="rp-f f2 l" off="SO-M-BTN-OFF.png" onClick={() => clearAll('solo')} title="Limpa todos os SOLO">CLEAR SOLO</Btn>
          <Btn className="rp-f f2 r" off="SO-M-BTN-OFF.png" onClick={() => clearAll('mute')} title="Desmuta todos os canais">CLEAR MUTE</Btn>
          <h4 className="rp-h h-masters"><span>MASTERS</span></h4>
          <Btn className="rp-m m-fx" off="AUXM_OFF.png" onClick={() => onView('fx')}>FX<br />MASTERS</Btn>
          <Btn className="rp-m m-sub" off="FXM_OFF.png" disabled>SUB<br />GROUPS</Btn>
          <Btn className="rp-m m-aux" off="SUBG_OFF.png" onClick={() => onView('aux')}>AUX<br />MASTERS</Btn>
          <Btn className="rp-m m-vca" off="VCA_OFF.png" disabled>VCA<br />MASTERS</Btn>
          <Btn className="rp-home" off="HOME_OFF.png" onClick={() => { onView('mix'); bank('start'); }} title="Início" />
        </div>
      ) : (
        <div className="rp-body rp-na">{tab}<small>indisponível na Axios</small></div>
      )}
    </aside>
  );
}
