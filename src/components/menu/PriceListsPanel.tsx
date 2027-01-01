import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Search, Tag, Trash2 } from 'lucide-react';
import { MenuItem } from '../../types';
import { formatCents, parseEurToCents } from '../../lib/totals';
import { matchesFoldedSearch } from '../../lib/search';
import { pluralAdjustedPrices } from '../../lib/plural';
import {
  PriceList,
  isPriceListActiveAt,
  loadPriceLists,
  savePriceLists,
} from '../../lib/articleMetaStore';

interface PriceListsPanelProps {
  menuItems: MenuItem[];
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

const DAY_LABELS = [
  { num: 1, label: 'Pon' },
  { num: 2, label: 'Tor' },
  { num: 3, label: 'Sre' },
  { num: 4, label: 'Čet' },
  { num: 5, label: 'Pet' },
  { num: 6, label: 'Sob' },
  { num: 0, label: 'Ned' },
];

export function PriceListsPanel({ menuItems, onShowToast }: PriceListsPanelProps) {
  const [lists, setLists] = useState<PriceList[]>(() => loadPriceLists());
  const [selectedId, setSelectedId] = useState<string | null>(() => loadPriceLists()[0]?.id ?? null);
  const [itemSearch, setItemSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const persist = (next: PriceList[]) => {
    setLists(next);
    savePriceLists(next);
  };

  const selected = useMemo(
    () => lists.find((l) => l.id === selectedId) ?? null,
    [lists, selectedId]
  );

  const saleItems = useMemo(() => {
    return menuItems
      .filter((m) => !m.archived && m.category !== 'stock_raw')
      .filter((m) => matchesFoldedSearch(itemSearch, m.name, m.code))
      .sort((a, b) => a.name.localeCompare(b.name, 'sl'));
  }, [menuItems, itemSearch]);

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) {
      onShowToast('Vnesite ime cenika (npr. Terasa, Vikend, Zaposleni).', 'error');
      return;
    }
    const created: PriceList = {
      id: `pl-${Date.now()}`,
      name,
      active: false,
      validFrom: '',
      validTo: '',
      days: [],
      startTime: '',
      endTime: '',
      prices: {},
      createdAt: new Date().toISOString(),
    };
    const next = [...lists, created];
    persist(next);
    setSelectedId(created.id);
    setNewName('');
    onShowToast(`Cenik »${name}« ustvarjen.`, 'success');
  };

  const updateSelected = (patch: Partial<PriceList>) => {
    if (!selected) return;
    persist(lists.map((l) => (l.id === selected.id ? { ...l, ...patch } : l)));
  };

  const toggleDay = (day: number) => {
    if (!selected) return;
    const has = selected.days.includes(day);
    updateSelected({
      days: has ? selected.days.filter((d) => d !== day) : [...selected.days, day],
    });
  };

  const saveItemOverride = (item: MenuItem, rawValue: string) => {
    if (!selected) return;
    const trimmed = rawValue.trim();
    const nextPrices = { ...selected.prices };
    if (!trimmed) {
      delete nextPrices[item.id];
    } else {
      const cents = parseEurToCents(trimmed);
      if (!Number.isFinite(cents) || cents < 0) {
        onShowToast('Vnesite veljavno ceno (0 € ali več).', 'error');
        return;
      }
      nextPrices[item.id] = cents;
    }
    updateSelected({ prices: nextPrices });
  };

  const now = new Date();

  return (
    <div className="my-4 space-y-4">
      <div className="bg-white border border-[#DEDFD8] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#282824] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#3D580B]" />
            Več cenikov z različnimi cenami (Advantik 1.3.7)
          </h2>
          <p className="text-[12px] text-[#63635D] mt-0.5">
            Ustvarite ločene cenike (npr. Zimski, Terasa, Happy Hour, Zaposleni) z absolutnimi cenami in časovno veljavnostjo. Prvi aktivni cenik, ki ustreza trenutnemu času, samodejno velja na blagajni.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            aria-label="Ime novega cenika"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ime novega cenika…"
            className="h-10 px-3 rounded-md border border-[#DEDFD8] text-[13px] w-48"
          />
          <button
            type="button"
            onClick={handleCreate}
            className="h-10 px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Dodaj cenik
          </button>
        </div>
      </div>

      {lists.length === 0 ? (
        <div className="bg-white border border-[#DEDFD8] rounded-lg p-8 text-center text-[13px] text-[#63635D]">
          Ni še dodatnih cenikov. Privzeto veljajo redne cene iz zavihka »Jedi in pijače«.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Sidebar list of price lists */}
          <div className="lg:col-span-4 space-y-2">
            {lists.map((pl) => {
              const live = isPriceListActiveAt(pl, now);
              const overrideCount = Object.keys(pl.prices).length;
              return (
                <button
                  key={pl.id}
                  type="button"
                  aria-pressed={selected?.id === pl.id}
                  onClick={() => {
                    setSelectedId(pl.id);
                    setPriceDrafts({});
                  }}
                  className={`w-full text-left p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    selected?.id === pl.id
                      ? 'bg-[#EDF3E4] border-[#3D580B]'
                      : 'bg-white border-[#DEDFD8] hover:bg-[#F7F6F3]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[14px] text-[#282824]">{pl.name}</div>
                      <div className="text-[11px] text-[#63635D] mt-0.5 tabular-nums">
                        {overrideCount} {pluralAdjustedPrices(overrideCount)}
                        {pl.startTime || pl.endTime
                          ? ` · ${pl.startTime || '00:00'}–${pl.endTime || '23:59'}`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        live
                          ? 'bg-[#256044] text-white'
                          : pl.active
                          ? 'bg-[#FFF2D1] text-[#825400]'
                          : 'bg-[#EAE9E3] text-[#63635D]'
                      }`}
                    >
                      {live ? 'Velja zdaj' : pl.active ? 'Načrtovan' : 'Neaktiven'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected price list editor */}
          {selected && (
            <div className="lg:col-span-8 bg-white border border-[#DEDFD8] rounded-lg overflow-hidden flex flex-col">
              <div className="p-4 border-b border-[#DEDFD8] bg-[#F7F6F3] space-y-3 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[16px] text-[#282824]">{selected.name}</span>
                    <button
                      type="button"
                      onClick={() => updateSelected({ active: !selected.active })}
                      className={`h-8 px-3 rounded-md text-[12px] font-semibold border inline-flex items-center gap-1 ${
                        selected.active
                          ? 'bg-[#3D580B] text-white border-[#3D580B]'
                          : 'bg-white text-[#282824] border-[#DEDFD8]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {selected.active ? 'Aktiven' : 'Aktiviraj'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = lists.filter((x) => x.id !== selected.id);
                      persist(next);
                      setSelectedId(next[0]?.id ?? null);
                      onShowToast(`Cenik »${selected.name}« izbrisan.`, 'info');
                    }}
                    className="h-8 px-2.5 rounded border border-[#DEDFD8] bg-white text-[#AD3030] text-[12px] inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Izbriši
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#63635D]">Velja od (datum)</span>
                    <input
                      type="date"
                      value={selected.validFrom}
                      onChange={(e) => updateSelected({ validFrom: e.target.value })}
                      className="h-9 px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#63635D]">Velja do (datum)</span>
                    <input
                      type="date"
                      value={selected.validTo}
                      onChange={(e) => updateSelected({ validTo: e.target.value })}
                      className="h-9 px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#63635D]">Ura od</span>
                    <input
                      type="time"
                      value={selected.startTime}
                      onChange={(e) => updateSelected({ startTime: e.target.value })}
                      className="h-9 px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[11px] text-[#63635D]">Ura do</span>
                    <input
                      type="time"
                      value={selected.endTime}
                      onChange={(e) => updateSelected({ endTime: e.target.value })}
                      className="h-9 px-2 rounded border border-[#DEDFD8] bg-white text-[12px]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#63635D] mr-1">Dnevi (prazno = vsi):</span>
                  {DAY_LABELS.map((d) => {
                    const checked = selected.days.includes(d.num);
                    return (
                      <button
                        key={d.num}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleDay(d.num)}
                        className={`h-7 px-2.5 rounded border text-[11px] font-semibold ${
                          checked
                            ? 'bg-[#282824] text-white border-[#282824]'
                            : 'bg-white text-[#282824] border-[#DEDFD8]'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 border-b border-[#DEDFD8]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Išči artikel za spremembo cene…"
                    className="h-9 pl-9 pr-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
              </div>

              <div className="max-h-[380px] overflow-y-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead className="bg-[#F7F6F3] border-b border-[#DEDFD8] text-[11px] text-[#63635D] sticky top-0">
                    <tr>
                      <th className="py-2 px-4">Artikel</th>
                      <th className="py-2 px-3 text-right">Redna cena</th>
                      <th className="py-2 px-4 text-right w-40">Cena v tem ceniku (€)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DEDFD8]">
                    {saleItems.map((it) => {
                      const override = selected.prices[it.id];
                      const draftVal =
                        priceDrafts[it.id] !== undefined
                          ? priceDrafts[it.id]
                          : override !== undefined
                          ? (override / 100).toFixed(2).replace('.', ',')
                          : '';
                      return (
                        <tr key={it.id} className="hover:bg-[#F7F6F3]/50">
                          <td className="py-2 px-4">
                            <div className="font-medium text-[#282824]">{it.name}</div>
                            <div className="text-[11px] text-[#63635D]">{it.code}</div>
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-[#63635D]">
                            {formatCents(it.priceCents)}
                          </td>
                          <td className="py-2 px-4 text-right">
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Cena za ${it.name} v ceniku ${selected.name}`}
                              placeholder="redna"
                              value={draftVal}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({ ...prev, [it.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.currentTarget.blur();
                                }
                              }}
                              onBlur={() => {
                                if (priceDrafts[it.id] !== undefined) {
                                  saveItemOverride(it, priceDrafts[it.id]);
                                  setPriceDrafts((prev) => {
                                    const copy = { ...prev };
                                    delete copy[it.id];
                                    return copy;
                                  });
                                }
                              }}
                              className={`h-8 w-24 px-2 rounded border text-right tabular-nums text-[13px] ${
                                override !== undefined
                                  ? 'border-[#3D580B] bg-[#EDF3E4]/60 font-bold text-[#3D580B]'
                                  : 'border-[#DEDFD8] bg-white'
                              }`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
