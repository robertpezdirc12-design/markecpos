import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Zap } from 'lucide-react';
import { Category, MenuItem } from '../../types';
import {
  BUTTON_COLOR_SWATCHES,
  QuickShortcut,
  QuickShortcutKind,
  loadQuickShortcuts,
  saveQuickShortcuts,
} from '../../lib/articleMetaStore';

interface QuickShortcutsPanelProps {
  menuItems: MenuItem[];
  categories: Category[];
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}

export function QuickShortcutsPanel({
  menuItems,
  categories,
  onShowToast,
}: QuickShortcutsPanelProps) {
  const [shortcuts, setShortcuts] = useState<QuickShortcut[]>(() => loadQuickShortcuts());
  const [kind, setKind] = useState<QuickShortcutKind>('item');
  const [targetId, setTargetId] = useState('');
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('#3D580B');

  const activeItems = menuItems.filter((m) => !m.archived && m.category !== 'stock_raw');

  const persist = (next: QuickShortcut[]) => {
    const normalized = next.map((s, idx) => ({ ...s, sortOrder: idx + 1 }));
    setShortcuts(normalized);
    saveQuickShortcuts(normalized);
  };

  const handleAdd = () => {
    let resolvedTarget = targetId;
    let defaultLabel = label.trim();

    if (kind === 'item') {
      const it = activeItems.find((m) => m.id === targetId);
      if (!it) {
        onShowToast('Izberite artikel za hitro tipko.', 'error');
        return;
      }
      if (!defaultLabel) defaultLabel = it.name;
    } else if (kind === 'category') {
      const cat = categories.find((c) => c.id === targetId);
      if (!cat) {
        onShowToast('Izberite skupino za hitro tipko.', 'error');
        return;
      }
      if (!defaultLabel) defaultLabel = cat.name;
    } else {
      resolvedTarget = targetId || '1';
      if (!defaultLabel) defaultLabel = `Hod ${resolvedTarget}`;
    }

    const next: QuickShortcut = {
      id: `qs-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind,
      targetId: resolvedTarget,
      label: defaultLabel,
      color,
      sortOrder: shortcuts.length + 1,
    };
    persist([...shortcuts, next]);
    setLabel('');
    setTargetId('');
    onShowToast(`Hitra tipka »${defaultLabel}« dodana na blagajno.`, 'success');
  };

  const move = (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= shortcuts.length) return;
    const copy = [...shortcuts];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    persist(copy);
  };

  const kindLabel = (k: QuickShortcutKind) =>
    k === 'item' ? 'Artikel' : k === 'category' ? 'Skupina' : 'Hod';

  return (
    <div className="my-4 space-y-4">
      <div className="bg-white border border-[#DEDFD8] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[#282824] flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#3D580B]" />
            Hitre tipke na vrhu blagajne (Advantik 1.3.8)
          </h2>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            Najpogostejši artikli, skupine ali klic hodov (Hod 1/2/3), ki se prikažejo kot vrstica hitrih bližnjic v blagajni.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-[13px]">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-[#63635D]">Vrsta tipke</span>
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as QuickShortcutKind);
                setTargetId('');
                setLabel('');
              }}
              className="h-10 px-3 rounded-md border border-[#DEDFD8] bg-white"
            >
              <option value="item">Artikel</option>
              <option value="category">Skupina artiklov</option>
              <option value="course">Hod (1 / 2 / 3)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-[12px] text-[#63635D]">Cilj</span>
            {kind === 'item' ? (
              <select
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  const it = activeItems.find((m) => m.id === e.target.value);
                  if (it && !label) setLabel(it.name);
                }}
                className="h-10 px-3 rounded-md border border-[#DEDFD8] bg-white"
              >
                <option value="">Izberite artikel…</option>
                {activeItems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </select>
            ) : kind === 'category' ? (
              <select
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  const cat = categories.find((c) => c.id === e.target.value);
                  if (cat && !label) setLabel(cat.name);
                }}
                className="h-10 px-3 rounded-md border border-[#DEDFD8] bg-white"
              >
                <option value="">Izberite skupino…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={targetId || '1'}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  setLabel(`Hod ${e.target.value}`);
                }}
                className="h-10 px-3 rounded-md border border-[#DEDFD8] bg-white"
              >
                <option value="1">Hod 1 (Predjedi)</option>
                <option value="2">Hod 2 (Glavne jedi)</option>
                <option value="3">Hod 3 (Sladice)</option>
              </select>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] text-[#63635D]">Napis na tipki</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="npr. Kava z mlekom"
              className="h-10 px-3 rounded-md border border-[#DEDFD8]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[12px] text-[#63635D] mr-1">Barva gumba:</span>
            {BUTTON_COLOR_SWATCHES.filter((s) => s.value).map((sw) => (
              <button
                key={sw.value}
                type="button"
                onClick={() => setColor(sw.value)}
                title={sw.label}
                aria-label={`Barva ${sw.label}`}
                className={`w-7 h-7 rounded-md border-2 transition-transform ${
                  color === sw.value ? 'border-[#282824] scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: sw.value }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleAdd}
            className="h-10 px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Dodaj hitro tipko
          </button>
        </div>
      </div>

      {/* Preview grid */}
      {shortcuts.length > 0 && (
        <div className="bg-white border border-[#DEDFD8] rounded-lg p-4 space-y-2.5">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[#63635D]">
            Predogled vrstice hitrih tipk v blagajni
          </div>
          <div className="flex flex-wrap gap-2">
            {shortcuts.map((s) => (
              <div
                key={s.id}
                className="h-10 px-3.5 rounded-lg text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                style={{ backgroundColor: s.color || '#3D580B' }}
              >
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* List for reordering */}
      <div className="bg-white border border-[#DEDFD8] rounded-lg overflow-x-auto">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[12px] text-[#63635D]">
            <tr>
              <th className="py-2.5 px-4 w-16">#</th>
              <th className="py-2.5 px-3">Napis</th>
              <th className="py-2.5 px-3">Vrsta</th>
              <th className="py-2.5 px-3">Barva</th>
              <th className="py-2.5 px-4 text-right">Urejanje</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DEDFD8]">
            {shortcuts.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#63635D]">
                  Ni še dodanih hitrih tipk. Ko dodate prvo, se samodejno prikažejo v vrstici na vrhu blagajne.
                </td>
              </tr>
            ) : (
              shortcuts.map((s, idx) => (
                <tr key={s.id} className="hover:bg-[#F7F6F3]/60">
                  <td className="py-2.5 px-4 tabular-nums text-[#63635D]">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#282824]">{s.label}</td>
                  <td className="py-2.5 px-3 text-[#63635D]">{kindLabel(s.kind)}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className="inline-block w-5 h-5 rounded border border-black/10"
                      style={{ backgroundColor: s.color || '#3D580B' }}
                    />
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      className="p-1.5 rounded border border-[#DEDFD8] bg-white disabled:opacity-30 mr-1"
                      aria-label="Premakni gor"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === shortcuts.length - 1}
                      onClick={() => move(idx, 1)}
                      className="p-1.5 rounded border border-[#DEDFD8] bg-white disabled:opacity-30 mr-1"
                      aria-label="Premakni dol"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => persist(shortcuts.filter((x) => x.id !== s.id))}
                      className="p-1.5 rounded border border-[#DEDFD8] bg-white text-[#AD3030] hover:bg-[#FDECEC]"
                      aria-label="Odstrani hitro tipko"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
