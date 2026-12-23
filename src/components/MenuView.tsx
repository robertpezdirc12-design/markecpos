import { useState, useMemo } from 'react';
import {
  MenuItem,
  Category,
  ModifierGroup,
  RecipeIngredient,
  Station,
  DEFAULT_STATION_BY_CATEGORY,
  StockChange,
} from '../types';
import { formatCents } from '../storage';
import {
  DISH_IMAGES_BASE_URL,
  PHOTO_LIBRARY,
  initialMenuItems,
  normalizeDishImageUrl,
} from '../demoData';
import { STATIONS, stationLabel } from '../lib/stations';
import { DishImage, StationChip } from './DishImage';
import { Modal } from './Modal';
import {
  Plus,
  Search,
  Pencil,
  Archive,
  Check,
  X,
  Layers,
  Sliders,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  AlertCircle,
  LayoutGrid,
  List,
  Trash2,
  Sparkles,
} from 'lucide-react';

interface MenuViewProps {
  menuItems: MenuItem[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  onSaveMenuItem: (item: MenuItem) => void;
  onSaveCategory: (category: Category) => void;
  onSaveCategoriesBatch: (categories: Category[]) => void;
  onSaveModifierGroup: (group: ModifierGroup) => void;
  onImportCatalogDefaults?: () => {
    addedCategories: number;
    addedGroups: number;
    addedItems: number;
  };
  onApplyStockChanges: (changes: StockChange[]) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function MenuView({
  menuItems,
  categories,
  modifierGroups,
  onSaveMenuItem,
  onSaveCategory,
  onSaveCategoriesBatch,
  onSaveModifierGroup,
  onImportCatalogDefaults,
  onApplyStockChanges,
  onShowToast,
}: MenuViewProps) {
  // Top-level tab: Menu Items vs Modifier Groups
  const [activeTab, setActiveTab] = useState<'items' | 'modifiers'>('items');
  const [itemsViewMode, setItemsViewMode] = useState<'table' | 'grid'>('table');

  // Selected category in sidebar (or 'all')
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Item Modal state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);

  // Item Form fields
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCategory, setFormCategory] = useState<string>('mains');
  const [formPriceDollars, setFormPriceDollars] = useState('0.00');
  const [formStation, setFormStation] = useState<Station>('grill');
  const [formTaxRate, setFormTaxRate] = useState<'reduced' | 'standard' | 'exempt'>('reduced');
  const [formDescription, setFormDescription] = useState('');
  const [formModifierGroupIds, setFormModifierGroupIds] = useState<string[]>([]);
  const [formAvailable, setFormAvailable] = useState(true);
  const [formImage, setFormImage] = useState<string | null>(null);
  const [formImageAlt, setFormImageAlt] = useState<string>('');
  const [formTrackStock, setFormTrackStock] = useState(false);
  const [formStockOnHand, setFormStockOnHand] = useState('0');
  const [formParLevel, setFormParLevel] = useState('16');
  const [formLowStockAt, setFormLowStockAt] = useState('4');
  const [formStockUnit, setFormStockUnit] = useState('kos');
  const [formRecipeIngredients, setFormRecipeIngredients] = useState<RecipeIngredient[]>([]);
  const [stockError, setStockError] = useState('');

  // Photo picker state
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false);
  const [pickerImage, setPickerImage] = useState<string | null>(null);
  const [pickerAlt, setPickerAlt] = useState<string>('');

  // Category Edit / Add Modal
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [catNameInput, setCatNameInput] = useState('');

  // Modifier Group Modal State
  const [editingGroup, setEditingGroup] = useState<ModifierGroup | null>(null);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupSelectionType, setGroupSelectionType] = useState<'single' | 'multiple'>('single');
  const [groupMinRequired, setGroupMinRequired] = useState(0);
  const [groupMaxAllowed, setGroupMaxAllowed] = useState(1);
  const [groupOptions, setGroupOptions] = useState<
    { id: string; name: string; priceDeltaCents: number }[]
  >([]);

  // Item count per category map
  const catItemCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of menuItems) {
      if (!item.archived) {
        counts.set(item.category, (counts.get(item.category) || 0) + 1);
      }
    }
    return counts;
  }, [menuItems]);

  const missingCatalogItemsCount = useMemo(() => {
    const existingIds = new Set(menuItems.map((m) => m.id));
    const existingNames = new Set(menuItems.map((m) => m.name.trim().toLowerCase()));
    return initialMenuItems.filter(
      (m) => !existingIds.has(m.id) && !existingNames.has(m.name.trim().toLowerCase())
    ).length;
  }, [menuItems]);

  // Filtered Menu Items
  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (item.archived) return false;
      const matchesCat =
        selectedCategory === 'all' || item.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  // Open Item Form
  const handleOpenItemForm = (item?: MenuItem) => {
    setStockError('');
    if (item) {
      setEditingItem(item);
      setFormName(item.name);
      setFormCode(item.code);
      setFormCategory(item.category);
      setFormPriceDollars((item.priceCents / 100).toFixed(2));
      setFormStation(item.station || DEFAULT_STATION_BY_CATEGORY[item.category] || 'grill');
      setFormTaxRate(
        item.taxCategory === 'exempt'
          ? 'exempt'
          : item.taxCategory === 'standard'
          ? 'standard'
          : 'reduced'
      );
      setFormDescription(item.description);
      setFormModifierGroupIds([...item.modifierGroupIds]);
      setFormAvailable(item.available);
      setFormImage(normalizeDishImageUrl(item.image));
      setFormImageAlt(item.imageAlt);
      setFormTrackStock(item.trackStock);
      setFormStockOnHand(String(item.stockOnHand));
      setFormParLevel(String(item.parLevel));
      setFormLowStockAt(String(item.lowStockAt));
      setFormStockUnit(item.stockUnit || 'kos');
      setFormRecipeIngredients(
        Array.isArray(item.recipeIngredients)
          ? item.recipeIngredients.map((r) => ({ ...r }))
          : []
      );
    } else {
      const cat = selectedCategory !== 'all' ? selectedCategory : 'mains';
      setEditingItem(null);
      setFormName('');
      setFormCode('');
      setFormCategory(cat);
      setFormPriceDollars('12.00');
      setFormStation(DEFAULT_STATION_BY_CATEGORY[cat] || 'grill');
      setFormTaxRate('reduced');
      setFormDescription('');
      setFormModifierGroupIds([]);
      setFormAvailable(true);
      setFormImage(null);
      setFormImageAlt('');
      setFormTrackStock(false);
      setFormStockOnHand('0');
      setFormParLevel('16');
      setFormLowStockAt('4');
      setFormStockUnit('kos');
      setFormRecipeIngredients([]);
    }
    setIsItemModalOpen(true);
  };

  // Save Item
  const handleSaveItem = () => {
    if (!formName.trim()) {
      onShowToast('Ime jedi je obvezno', 'error');
      return;
    }
    const parsedCents = Math.round(parseFloat(formPriceDollars || '0') * 100);
    if (isNaN(parsedCents) || parsedCents < 0) {
      onShowToast('Neveljavna cena', 'error');
      return;
    }

    const round2 = (n: number) => Math.max(0, Math.round(n * 100) / 100);
    const onHand = round2(Number(formStockOnHand) || 0);
    const par = round2(Number(formParLevel) || 0);
    const lowAt = round2(Number(formLowStockAt) || 0);

    if (formTrackStock && lowAt > par) {
      setStockError('Prag nizke zaloge ne sme biti višji od ciljne zaloge.');
      return;
    }
    setStockError('');

    const prevOnHand = editingItem ? editingItem.stockOnHand : onHand;
    const itemId = editingItem ? editingItem.id : `item-${Date.now()}`;

    const cleanRecipe = formRecipeIngredients
      .filter((r) => r.ingredientItemId && r.ingredientItemId !== itemId && r.quantityPerUnit > 0)
      .map((r) => ({
        ingredientItemId: r.ingredientItemId,
        ingredientName: r.ingredientName,
        quantityPerUnit: Math.round(r.quantityPerUnit * 1000) / 1000,
        unit: r.unit || 'kos',
      }));

    const itemToSave: MenuItem = {
      id: itemId,
      name: formName.trim(),
      code: formCode.trim() || `JED-${Math.floor(Math.random() * 900 + 100)}`,
      category: formCategory,
      priceCents: parsedCents,
      description: formDescription.trim(),
      available: formTrackStock && onHand === 0 ? false : formAvailable,
      station: formStation,
      taxCategory: formTaxRate,
      ingredientsAllergens: editingItem?.ingredientsAllergens || '',
      modifierGroupIds: formModifierGroupIds,
      archived: false,
      image: formImage,
      imageAlt: formImage ? formImageAlt : '',
      trackStock: formTrackStock,
      stockOnHand: formTrackStock ? (editingItem ? prevOnHand : onHand) : 0,
      parLevel: formTrackStock ? par : 0,
      lowStockAt: formTrackStock ? lowAt : 0,
      autoEightySixed: formTrackStock && onHand === 0 ? true : editingItem?.autoEightySixed || false,
      stockUnit: formStockUnit || 'kos',
      recipeIngredients: cleanRecipe,
    };

    onSaveMenuItem(itemToSave);
    if (editingItem && formTrackStock && onHand !== prevOnHand) {
      onApplyStockChanges([
        {
          menuItemId: itemId,
          setTo: onHand,
          reason: 'count',
          note: 'Urejeno v jedilniku',
        },
      ]);
    }
    setIsItemModalOpen(false);
    onShowToast(`Shranjeno: ${itemToSave.name}`, 'success');
  };

  // Toggle 86 / Available
  const handleToggleAvailable = (item: MenuItem) => {
    const nextAvail = !item.available;
    const updated: MenuItem = { ...item, available: nextAvail };
    onSaveMenuItem(updated);
    onShowToast(
      nextAvail ? `${item.name} je zdaj na voljo` : `${item.name} je označeno kot razprodano`,
      nextAvail ? 'success' : 'warning'
    );
  };

  // Archive Item
  const handleArchiveItem = (item: MenuItem) => {
    const updated: MenuItem = { ...item, archived: true };
    onSaveMenuItem(updated);
    onShowToast(`Arhivirano: ${item.name}`, 'info');
  };

  // Move Category Up / Down
  const handleMoveCategory = (index: number, direction: 'up' | 'down') => {
    const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;

    const temp = sorted[index];
    sorted[index] = sorted[targetIdx];
    sorted[targetIdx] = temp;

    const updated = sorted.map((cat, idx) => ({ ...cat, sortOrder: idx + 1 }));
    onSaveCategoriesBatch(updated);
  };

  // Toggle Category Visibility
  const handleToggleCategoryVisible = (cat: Category) => {
    const updated = { ...cat, visible: !cat.visible };
    onSaveCategory(updated);
    onShowToast(
      `Kategorija ${cat.name} je ${updated.visible ? 'vidna' : 'skrita'} na blagajni`,
      'info'
    );
  };

  // Save Modifier Group
  const handleOpenGroupModal = (group?: ModifierGroup) => {
    if (group) {
      setEditingGroup(group);
      setGroupName(group.name);
      setGroupSelectionType(group.selectionType);
      setGroupMinRequired(group.minRequired);
      setGroupMaxAllowed(group.maxAllowed);
      setGroupOptions(group.options.map((o) => ({ ...o })));
    } else {
      setEditingGroup(null);
      setGroupName('');
      setGroupSelectionType('single');
      setGroupMinRequired(0);
      setGroupMaxAllowed(1);
      setGroupOptions([
        { id: `opt-${Date.now()}-1`, name: 'Osnovno', priceDeltaCents: 0 },
      ]);
    }
    setIsGroupModalOpen(true);
  };

  const handleSaveModifierGroup = () => {
    if (!groupName.trim()) {
      onShowToast('Ime skupine dodatkov je obvezno', 'error');
      return;
    }
    if (groupOptions.length === 0) {
      onShowToast('Dodajte vsaj eno možnost v skupino', 'error');
      return;
    }

    const group: ModifierGroup = {
      id: editingGroup ? editingGroup.id : `mg-${Date.now()}`,
      name: groupName.trim(),
      selectionType: groupSelectionType,
      minRequired: groupMinRequired,
      maxAllowed: groupSelectionType === 'single' ? 1 : groupMaxAllowed,
      options: groupOptions,
    };

    onSaveModifierGroup(group);
    setIsGroupModalOpen(false);
    onShowToast(`Skupina dodatkov ${group.name} je shranjena`, 'success');
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-[#DEDFD8]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#282824] leading-tight">
            Jedilnik in dodatki
          </h1>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            Urejanje jedi, cen, razpoložljivosti in skupin dodatkov
          </p>
        </div>

        {/* Top Tab Toggle: Items vs Modifiers */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#DEDFD8] bg-white p-0.5">
            <button
              onClick={() => setActiveTab('items')}
              className={`px-3 py-1.5 text-[13px] font-semibold rounded flex items-center gap-1.5 transition-colors ${
                activeTab === 'items'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              <Layers className="w-4 h-4" />
              Jedi in pijače
            </button>
            <button
              onClick={() => setActiveTab('modifiers')}
              className={`px-3 py-1.5 text-[13px] font-semibold rounded flex items-center gap-1.5 transition-colors ${
                activeTab === 'modifiers'
                  ? 'bg-[#282824] text-white'
                  : 'text-[#63635D] hover:text-[#282824]'
              }`}
            >
              <Sliders className="w-4 h-4" />
              Skupine dodatkov
            </button>
          </div>

          {activeTab === 'items' && onImportCatalogDefaults && missingCatalogItemsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const res = onImportCatalogDefaults();
                if (res.addedItems === 0 && res.addedCategories === 0 && res.addedGroups === 0) {
                  onShowToast('Vsi standardni artikli lokala so že v jedilniku.', 'info');
                } else {
                  onShowToast(
                    `Dodanih ${res.addedItems} artiklov lokala` +
                      (res.addedCategories > 0 ? ` in ${res.addedCategories} kategorij` : '') +
                      ' brez prepisovanja obstoječih.',
                    'success'
                  );
                }
              }}
              title="Varno dodaj manjkajoče pijače, kave, sladice, pice in jedi brez prepisovanja obstoječega jedilnika"
              className="h-[38px] px-3.5 rounded-md border border-[#3D580B] bg-[#EDF3E4] text-[#3D580B] text-[13px] font-semibold hover:bg-[#dfe9cf] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              Dopolni katalog (+{missingCatalogItemsCount})
            </button>
          )}

          {activeTab === 'items' && (
            <button
              onClick={() => handleOpenItemForm()}
              className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Nova jed
            </button>
          )}

          {activeTab === 'modifiers' && (
            <button
              onClick={() => handleOpenGroupModal()}
              className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Nova skupina
            </button>
          )}
        </div>
      </div>

      {activeTab === 'items' ? (
        /* TWO-COLUMN MANAGEMENT INTERFACE: Categories on left (240px), Item Table on right */
        <div className="flex flex-col md:flex-row gap-6 my-4 flex-1">
          {/* Category List Sidebar (Left) */}
          <div className="w-full md:w-[240px] flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between pb-1 border-b border-[#DEDFD8]">
              <span className="text-[12px] font-bold uppercase tracking-wider text-[#63635D]">
                Kategorije
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`p-2.5 rounded-lg text-left text-[14px] font-semibold flex items-center justify-between transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-[#EDF3E4] text-[#3D580B] border border-[#3D580B]'
                    : 'bg-white text-[#282824] border border-[#DEDFD8] hover:bg-[#F7F6F3]'
                }`}
              >
                <span>Vse jedi</span>
                <span className="text-[12px] tabular-nums font-normal text-[#63635D]">
                  {menuItems.filter((i) => !i.archived).length}
                </span>
              </button>

              {categories
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((cat, idx) => {
                  const isSelected = selectedCategory === cat.id;
                  const count = catItemCounts.get(cat.id) || 0;

                  return (
                    <div
                      key={cat.id}
                      className={`p-2 rounded-lg text-left text-[13px] flex items-center justify-between border transition-colors ${
                        isSelected
                          ? 'bg-[#EDF3E4] text-[#3D580B] border-[#3D580B] font-semibold'
                          : 'bg-white text-[#282824] border-[#DEDFD8] hover:bg-[#F7F6F3]'
                      }`}
                    >
                      <button
                        onClick={() => setSelectedCategory(cat.id)}
                        className="flex-1 text-left flex items-center justify-between pr-2"
                      >
                        <span className="truncate">{cat.name}</span>
                        <span className="text-[11px] text-[#63635D] tabular-nums">
                          {count}
                        </span>
                      </button>

                      {/* Reorder and visibility controls */}
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => handleMoveCategory(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1 text-[#63635D] disabled:opacity-20 hover:text-black"
                          title="Premakni kategorijo gor"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleMoveCategory(idx, 'down')}
                          disabled={idx === categories.length - 1}
                          className="p-1 text-[#63635D] disabled:opacity-20 hover:text-black"
                          title="Premakni kategorijo dol"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleToggleCategoryVisible(cat)}
                          className={`p-1 ${
                            cat.visible ? 'text-[#256044]' : 'text-[#AD3030]'
                          }`}
                          title={
                            cat.visible
                              ? 'Vidno na blagajni'
                              : 'Skrito na blagajni'
                          }
                        >
                          {cat.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Item Table / Grid (Right) */}
          <div className="flex-1 flex flex-col gap-3 min-w-0">
            {/* Search filter bar + View toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#63635D] absolute left-3 top-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Išči po imenu, šifri ali opisu..."
                  className="h-[44px] pl-9 pr-3 w-full rounded-lg border border-[#DEDFD8] bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3D580B]"
                />
              </div>
              <div className="inline-flex rounded-lg border border-[#DEDFD8] bg-white p-0.5 shrink-0">
                <button
                  type="button"
                  aria-label="Tabelarični pogled"
                  aria-pressed={itemsViewMode === 'table'}
                  onClick={() => setItemsViewMode('table')}
                  className={`w-11 h-10 rounded-md flex items-center justify-center ${
                    itemsViewMode === 'table' ? 'bg-[#282824] text-white' : 'text-[#282824]'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Mrežni pogled"
                  aria-pressed={itemsViewMode === 'grid'}
                  onClick={() => setItemsViewMode('grid')}
                  className={`w-11 h-10 rounded-md flex items-center justify-center ${
                    itemsViewMode === 'grid' ? 'bg-[#282824] text-white' : 'text-[#282824]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>

            {itemsViewMode === 'grid' ? (
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}
              >
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white border border-[#DEDFD8] rounded-[10px] overflow-hidden flex flex-col"
                  >
                    <div className="relative">
                      <StationChip station={item.station} />
                      <DishImage
                        item={item}
                        variant="tile"
                        sizes="200px"
                        className={`w-full aspect-[3/2] ${!item.available ? 'opacity-45 grayscale-[60%]' : ''}`}
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="font-serif font-semibold text-[15px] leading-[19px] text-[#282824] line-clamp-2">
                          {item.name}
                        </div>
                        <div className="mt-1 font-bold text-[15px] tabular-nums text-[#282824]">
                          {formatCents(item.priceCents)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 pt-2 border-t border-[#DEDFD8]">
                        <button
                          type="button"
                          onClick={() => handleToggleAvailable(item)}
                          className={`flex-1 h-11 px-2 rounded text-[12px] font-semibold border ${
                            item.available
                              ? 'bg-[#EAF5EE] text-[#256044] border-[#256044]/30'
                              : 'bg-[#FDECEC] text-[#AD3030] border-[#AD3030]/30'
                          }`}
                        >
                          {item.available ? 'Na voljo' : 'Razprodano'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenItemForm(item)}
                          className="h-11 px-3 rounded border border-[#DEDFD8] bg-white text-[12px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
                        >
                          Uredi
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            /* Table */
            <div className="bg-white rounded-lg border border-[#DEDFD8] overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#DEDFD8] bg-[#F7F6F3] text-[11px] font-semibold text-[#63635D] uppercase tracking-wider">
                      <th className="p-3">Ime in šifra</th>
                      <th className="p-3">Kategorija</th>
                      <th className="p-3">Cena z DDV</th>
                      <th className="p-3">Postaja</th>
                      <th className="p-3">DDV</th>
                      <th className="p-3 text-center">Dodatki</th>
                      <th className="p-3">Razpoložljivost</th>
                      <th className="p-3 text-right">Dejanja</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DEDFD8]">
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-[#63635D]">
                          Nobena jed ne ustreza trenutnemu filtru.
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((item) => {
                        const catName =
                          categories.find((c) => c.id === item.category)?.name || item.category;
                        return (
                        <tr
                          key={item.id}
                          className={`hover:bg-[#F7F6F3]/70 transition-colors ${
                            !item.available ? 'bg-[#F7F6F3]/40' : ''
                          }`}
                        >
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <DishImage
                                item={item}
                                variant="thumb"
                                sizes="60px"
                                rounded="rounded-[4px]"
                                className="w-[60px] h-[40px] shrink-0"
                              />
                              <div>
                                <span className="font-semibold text-[#282824] block leading-tight font-serif text-[15px]">
                                  {item.name}
                                </span>
                                <span className="text-[11px] text-[#63635D]">
                                  {item.code}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="p-3 text-[#63635D]">
                            {catName}
                          </td>

                          <td className="p-3 font-bold tabular-nums text-[#282824]">
                            {formatCents(item.priceCents)}
                          </td>

                          <td className="p-3 text-[#63635D]">
                            {stationLabel(item.station)}
                          </td>

                          <td className="p-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                                item.taxCategory === 'exempt'
                                  ? 'bg-[#F7F6F3] text-[#63635D] border border-[#DEDFD8]'
                                  : item.taxCategory === 'standard'
                                  ? 'bg-[#FFF2D1] text-[#825400]'
                                  : 'bg-[#EAF5EE] text-[#256044]'
                              }`}
                            >
                              {item.taxCategory === 'exempt'
                                ? '0 % oproščeno'
                                : item.taxCategory === 'standard'
                                ? '22 % DDV'
                                : '9,5 % DDV'}
                            </span>
                          </td>

                          <td className="p-3 text-center tabular-nums font-semibold">
                            {item.modifierGroupIds.length > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-[#EDF3E4] text-[#3D580B] text-[11px]">
                                {item.modifierGroupIds.length} skup.
                              </span>
                            ) : (
                              <span className="text-[#63635D] text-[11px]">Brez</span>
                            )}
                          </td>

                          {/* Direct Row Action: 86 / Available Toggle */}
                          <td className="p-3">
                            <button
                              onClick={() => handleToggleAvailable(item)}
                              className={`h-[30px] px-2.5 rounded text-[12px] font-semibold border transition-colors flex items-center gap-1.5 ${
                                item.available
                                  ? 'bg-[#EAF5EE] text-[#256044] border-[#256044]/30 hover:bg-[#d8edd0]'
                                  : 'bg-[#FDECEC] text-[#AD3030] border-[#AD3030]/30 hover:bg-[#fad4d4]'
                              }`}
                            >
                              {item.available ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  Na voljo
                                </>
                              ) : (
                                <>
                                  <X className="w-3 h-3" />
                                  Razprodano
                                </>
                              )}
                            </button>
                          </td>

                          {/* Edit / Archive actions */}
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => handleOpenItemForm(item)}
                                className="p-1.5 rounded text-[#63635D] hover:text-[#282824] hover:bg-[#F7F6F3]"
                                title="Uredi podrobnosti jedi"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleArchiveItem(item)}
                                className="p-1.5 rounded text-[#AD3030] hover:bg-[#FDECEC]"
                                title="Arhiviraj jed"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        </div>
      ) : (
        /* MODIFIER GROUPS TAB */
        <div className="my-4 flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modifierGroups.map((group) => (
              <div
                key={group.id}
                className="p-4 rounded-lg border border-[#DEDFD8] bg-white flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between pb-2 border-b border-[#DEDFD8]">
                    <div>
                      <h3 className="font-bold text-[16px] text-[#282824]">
                        {group.name}
                      </h3>
                      <span className="text-[12px] text-[#63635D]">
                        {group.selectionType === 'single'
                          ? 'Enojna izbira'
                          : `Več izbir (min ${group.minRequired}, max ${group.maxAllowed})`}
                      </span>
                    </div>
                    <button
                      onClick={() => handleOpenGroupModal(group)}
                      className="p-1.5 rounded text-[#63635D] hover:text-[#282824] hover:bg-[#F7F6F3]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Options List */}
                  <div className="flex flex-col gap-1 pt-3">
                    {group.options.map((opt) => (
                      <div
                        key={opt.id}
                        className="flex justify-between items-center text-[13px] py-1 border-b border-[#DEDFD8]/40"
                      >
                        <span className="text-[#282824]">{opt.name}</span>
                        <span className="font-semibold tabular-nums text-[#63635D]">
                          {opt.priceDeltaCents > 0
                            ? `+${formatCents(opt.priceDeltaCents)}`
                            : 'Brez doplačila'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 text-[12px] text-[#63635D]">
                  {group.minRequired > 0 ? (
                    <span className="text-[#3D580B] font-semibold">
                      Obvezna izbira za gosta
                    </span>
                  ) : (
                    <span>Neobvezni dodatek</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Item Create / Edit Modal */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div 
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-lg p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                {editingItem ? `Uredi: ${editingItem.name}` : 'Nova jed na jedilniku'}
              </h3>
              <button
                onClick={() => setIsItemModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              {/* Photo field */}
              <div className="p-3 rounded-lg bg-[#F7F6F3] border border-[#DEDFD8] flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <DishImage
                  item={{
                    name: formName || 'Nova jed',
                    image: formImage,
                    imageAlt: formImageAlt,
                    category: formCategory,
                    code: formCode,
                  }}
                  variant="tile"
                  sizes="240px"
                  rounded="rounded-[8px]"
                  className="w-[240px] h-[160px] shrink-0"
                />
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerImage(formImage);
                      setPickerAlt(formImageAlt);
                      setIsPhotoPickerOpen(true);
                    }}
                    className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3]"
                  >
                    Izberi fotografijo
                  </button>
                  <p className="text-[12px] text-[#63635D]">
                    Fotografije so iz vgrajene knjižnice. Nalaganje datotek ni podprto.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Ime jedi *
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="npr. Domači kruh z drožmi"
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Kratka šifra
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="npr. PRD-01"
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Kategorija *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Cena z DDV (€) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={formPriceDollars}
                    onChange={(e) => setFormPriceDollars(e.target.value)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px] font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Kuhinjska postaja
                  </label>
                  <select
                    value={formStation}
                    onChange={(e) => setFormStation(e.target.value as Station)}
                    className="h-[44px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                  >
                    {STATIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Stopnja DDV
                  </label>
                  <select
                    value={formTaxRate}
                    onChange={(e) =>
                      setFormTaxRate(e.target.value as 'reduced' | 'standard' | 'exempt')
                    }
                    className="h-[44px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                  >
                    <option value="reduced">9,5 % DDV (hrana, brezalk.)</option>
                    <option value="standard">22 % DDV (alkohol, ostalo)</option>
                    <option value="exempt">0 % oproščeno</option>
                  </select>
                </div>
              </div>

              {/* Stock fieldset */}
              <fieldset className="p-3 rounded-lg border border-[#DEDFD8] space-y-3">
                <div className="flex items-center justify-between">
                  <legend className="text-[13px] font-semibold text-[#282824]">Zaloga</legend>
                  <label className="flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                    <span>Sledi porcijam</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={formTrackStock}
                      onClick={() => setFormTrackStock((v) => !v)}
                      className={`w-12 h-7 rounded-full transition-colors p-0.5 ${
                        formTrackStock ? 'bg-[#3D580B]' : 'bg-[#DEDFD8]'
                      }`}
                    >
                      <span
                        className={`block w-6 h-6 rounded-full bg-white transition-transform ${
                          formTrackStock ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </label>
                </div>
                {formTrackStock && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[12px] text-[#63635D] mb-1">Na zalogi</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={formStockOnHand}
                        onChange={(e) => setFormStockOnHand(e.target.value)}
                        className="h-11 px-2.5 w-full rounded border border-[#DEDFD8] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#63635D] mb-1">Ciljna zaloga</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={formParLevel}
                        onChange={(e) => {
                          setFormParLevel(e.target.value);
                          setStockError('');
                        }}
                        className="h-11 px-2.5 w-full rounded border border-[#DEDFD8] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#63635D] mb-1">Prag opozorila</label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={formLowStockAt}
                        onChange={(e) => {
                          setFormLowStockAt(e.target.value);
                          setStockError('');
                        }}
                        className="h-11 px-2.5 w-full rounded border border-[#DEDFD8] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#63635D] mb-1">Enota</label>
                      <select
                        value={formStockUnit}
                        onChange={(e) => setFormStockUnit(e.target.value)}
                        className="h-11 px-2.5 w-full rounded border border-[#DEDFD8] bg-white text-[13px]"
                      >
                        <option value="kos">kos</option>
                        <option value="l">l (liter)</option>
                        <option value="ml">ml</option>
                        <option value="kg">kg</option>
                        <option value="g">g</option>
                      </select>
                    </div>
                  </div>
                )}
                {stockError && <p className="text-[12px] text-[#AD3030]">{stockError}</p>}
              </fieldset>

              {/* Normativi / Recepture fieldset */}
              <fieldset className="p-3 rounded-lg border border-[#DEDFD8] space-y-2.5 bg-[#F7F6F3]/50">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <legend className="text-[13px] font-semibold text-[#282824]">
                      Normativi / receptura (odštevanje sestavin)
                    </legend>
                    <p className="text-[11px] text-[#63635D]">
                      Ob prodaji te jedi se izbranim sledenim artiklom samodejno odšteje spodnja količina.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const candidate = menuItems.find(
                        (m) =>
                          !m.archived &&
                          m.trackStock &&
                          m.id !== editingItem?.id &&
                          !formRecipeIngredients.some((r) => r.ingredientItemId === m.id)
                      );
                      if (!candidate) {
                        onShowToast(
                          'Najprej na drugem artiklu vklopite sledenje zalogi (npr. kava, mleko, meso).',
                          'info'
                        );
                        return;
                      }
                      setFormRecipeIngredients((prev) => [
                        ...prev,
                        {
                          ingredientItemId: candidate.id,
                          ingredientName: candidate.name,
                          quantityPerUnit: 1,
                          unit: candidate.stockUnit || 'kos',
                        },
                      ]);
                    }}
                    className="h-[32px] px-2.5 rounded border border-[#3D580B] bg-white text-[#3D580B] text-[12px] font-semibold hover:bg-[#EDF3E4] shrink-0"
                  >
                    + Dodaj sestavino
                  </button>
                </div>

                {formRecipeIngredients.length > 0 && (
                  <div className="space-y-2">
                    {formRecipeIngredients.map((ing, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-white p-2 rounded border border-[#DEDFD8]">
                        <select
                          value={ing.ingredientItemId}
                          onChange={(e) => {
                            const picked = menuItems.find((m) => m.id === e.target.value);
                            if (!picked) return;
                            setFormRecipeIngredients((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      ingredientItemId: picked.id,
                                      ingredientName: picked.name,
                                      unit: picked.stockUnit || 'kos',
                                    }
                                  : row
                              )
                            );
                          }}
                          className="h-[36px] px-2 flex-1 min-w-0 rounded border border-[#DEDFD8] text-[12px] bg-white"
                        >
                          {menuItems
                            .filter((m) => !m.archived && m.trackStock && m.id !== editingItem?.id)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.stockUnit || 'kos'})
                              </option>
                            ))}
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={ing.quantityPerUnit}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setFormRecipeIngredients((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, quantityPerUnit: Number.isFinite(val) ? val : 0 }
                                  : row
                              )
                            );
                          }}
                          className="h-[36px] w-20 px-2 rounded border border-[#DEDFD8] text-[12px] tabular-nums text-right"
                          aria-label="Količina normativa na enoto"
                        />
                        <span className="text-[11px] text-[#63635D] w-7 shrink-0">
                          {ing.unit || 'kos'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormRecipeIngredients((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 rounded text-[#AD3030] hover:bg-[#FDECEC]"
                          aria-label="Odstrani sestavino"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </fieldset>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Opis jedi
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Sestavine, alergeni ali velikost porcije..."
                  className="p-2 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              {/* Modifier Groups Assignment */}
              <div className="flex flex-col gap-1.5">
                <label className="font-medium text-[#282824] block">
                  Dodeljene skupine dodatkov
                </label>
                <div className="grid grid-cols-2 gap-2 p-2 rounded border border-[#DEDFD8] bg-[#F7F6F3] max-h-40 overflow-y-auto">
                  {modifierGroups.map((group) => {
                    const isChecked = formModifierGroupIds.includes(group.id);
                    return (
                      <label
                        key={group.id}
                        className="flex items-center gap-2 text-[13px] cursor-pointer bg-white p-2 rounded border border-[#DEDFD8]"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            if (isChecked) {
                              setFormModifierGroupIds(
                                formModifierGroupIds.filter((id) => id !== group.id)
                              );
                            } else {
                              setFormModifierGroupIds([
                                ...formModifierGroupIds,
                                group.id,
                              ]);
                            }
                          }}
                          className="text-[#3D580B] focus:ring-[#3D580B]"
                        />
                        <span>{group.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Immediate Availability */}
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formAvailable}
                  onChange={(e) => setFormAvailable(e.target.checked)}
                  className="text-[#3D580B] focus:ring-[#3D580B]"
                />
                <span className="font-medium text-[#282824]">
                  Jed je trenutno na voljo
                </span>
              </label>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsItemModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleSaveItem}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Shrani jed
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modifier Group Create / Edit Modal */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div 
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                {editingGroup ? `Uredi: ${editingGroup.name}` : 'Nova skupina dodatkov'}
              </h3>
              <button
                onClick={() => setIsGroupModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Ime skupine *
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="npr. Vrsta mleka, Priloga"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Vrsta izbire
                  </label>
                  <select
                    value={groupSelectionType}
                    onChange={(e) => setGroupSelectionType(e.target.value as any)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                  >
                    <option value="single">Enojna izbira</option>
                    <option value="multiple">Več izbir</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Najmanj izbir (0 = neobvezno)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="5"
                    value={groupMinRequired}
                    onChange={(e) => setGroupMinRequired(parseInt(e.target.value) || 0)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
              </div>

              {groupSelectionType === 'multiple' && (
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Največ dovoljenih izbir
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={groupMaxAllowed}
                    onChange={(e) => setGroupMaxAllowed(parseInt(e.target.value) || 1)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
              )}

              {/* Options list editor */}
              <div className="flex flex-col gap-2 pt-2 border-t border-[#DEDFD8]">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-[#282824]">Možnosti</span>
                  <button
                    type="button"
                    onClick={() =>
                      setGroupOptions([
                        ...groupOptions,
                        {
                          id: `opt-${Date.now()}-${groupOptions.length + 1}`,
                          name: '',
                          priceDeltaCents: 0,
                        },
                      ])
                    }
                    className="text-[#3D580B] text-[12px] font-bold hover:underline"
                  >
                    + Dodaj možnost
                  </button>
                </div>

                {groupOptions.map((opt, i) => (
                  <div key={opt.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Ime možnosti"
                      value={opt.name}
                      onChange={(e) => {
                        const updated = [...groupOptions];
                        updated[i].name = e.target.value;
                        setGroupOptions(updated);
                      }}
                      className="h-[36px] px-2.5 flex-1 rounded border border-[#DEDFD8] text-[13px]"
                    />
                    <div className="relative w-24">
                      <span className="absolute left-2 top-2 text-[#63635D] text-[12px]">
                        +€
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={(opt.priceDeltaCents / 100).toFixed(2)}
                        onChange={(e) => {
                          const val = Math.round(parseFloat(e.target.value || '0') * 100);
                          const updated = [...groupOptions];
                          updated[i].priceDeltaCents = isNaN(val) ? 0 : val;
                          setGroupOptions(updated);
                        }}
                        className="h-[36px] pl-7 pr-2 w-full rounded border border-[#DEDFD8] text-[13px] tabular-nums"
                      />
                    </div>
                    {groupOptions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setGroupOptions(groupOptions.filter((_, idx) => idx !== i))
                        }
                        className="p-1 text-[#AD3030]"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsGroupModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleSaveModifierGroup}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Shrani skupino
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Photo Picker Modal */}
      <Modal
        open={isPhotoPickerOpen}
        onClose={() => setIsPhotoPickerOpen(false)}
        titleId="photo-picker-title"
        maxWidthClass="max-w-[720px]"
      >
        <div className="p-4 border-b border-[#DEDFD8] flex items-center justify-between">
          <h2 id="photo-picker-title" className="font-serif font-semibold text-[20px] text-[#282824]">
            Izberi fotografijo iz knjižnice
          </h2>
          <button
            type="button"
            onClick={() => setIsPhotoPickerOpen(false)}
            aria-label="Zapri izbirnik fotografij"
            className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#63635D] hover:bg-[#F7F6F3]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}
          >
            <button
              type="button"
              aria-pressed={pickerImage === null}
              onClick={() => {
                setPickerImage(null);
                setPickerAlt('');
              }}
              className={`rounded-lg border p-1.5 text-left flex flex-col gap-1.5 ${
                pickerImage === null
                  ? 'border-[#3D580B] ring-[3px] ring-[#3D580B]'
                  : 'border-[#DEDFD8] hover:border-[#3D580B]'
              }`}
            >
              <DishImage
                item={{
                  name: formName || 'Nova jed',
                  image: null,
                  imageAlt: '',
                  category: formCategory,
                  code: formCode,
                }}
                variant="tile"
                sizes="140px"
                rounded="rounded-[6px]"
                className="w-full aspect-[3/2]"
              />
              <span className="text-[12px] font-semibold text-[#282824] leading-tight">
                Brez fotografije
              </span>
            </button>

            {PHOTO_LIBRARY.map((entry) => {
              const src = `${DISH_IMAGES_BASE_URL}/${entry.file}`;
              const selected = normalizeDishImageUrl(pickerImage) === src;
              const usedBy = menuItems.find(
                (m) => normalizeDishImageUrl(m.image) === src && m.id !== editingItem?.id
              );
              const sourceItem = menuItems.find((m) => m.id === entry.sourceItemId);
              return (
                <button
                  key={entry.file}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setPickerImage(src);
                    setPickerAlt(entry.alt);
                  }}
                  className={`rounded-lg border p-1.5 text-left flex flex-col gap-1.5 ${
                    selected
                      ? 'border-[#3D580B] ring-[3px] ring-[#3D580B]'
                      : 'border-[#DEDFD8] hover:border-[#3D580B]'
                  }`}
                >
                  <DishImage
                    item={{
                      name: sourceItem?.name || entry.file,
                      image: src,
                      imageAlt: entry.alt,
                      category: sourceItem?.category || 'mains',
                      code: '',
                    }}
                    variant="tile"
                    sizes="140px"
                    rounded="rounded-[6px]"
                    className="w-full aspect-[3/2]"
                  />
                  <span className="text-[12px] font-medium text-[#282824] leading-tight line-clamp-2">
                    {sourceItem?.name || entry.file}
                  </span>
                  {usedBy && (
                    <span className="text-[11px] text-[#63635D] leading-tight truncate">
                      Uporabljeno pri: {usedBy.name}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 border-t border-[#DEDFD8] flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsPhotoPickerOpen(false)}
            className="h-11 px-4 rounded-lg border border-[#DEDFD8] bg-white text-[14px] font-semibold"
          >
            Prekliči
          </button>
          <button
            type="button"
            onClick={() => {
              setFormImage(pickerImage);
              setFormImageAlt(pickerAlt);
              setIsPhotoPickerOpen(false);
            }}
            className="h-11 px-5 rounded-lg bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
          >
            Uporabi fotografijo
          </button>
        </div>
      </Modal>
    </div>
  );
}
