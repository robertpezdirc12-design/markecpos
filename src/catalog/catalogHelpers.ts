import {
  DEFAULT_STATION_BY_CATEGORY,
  MenuItem,
  RecipeIngredient,
  Station,
} from '../types';

export type StockTuple = [onHand: number, par: number, lowAt: number, unit: string];

export type RecipeRef = [ingredientId: string, ingredientName: string, qty: number, unit: string];

/**
 * Compact tuple for a MenuItem:
 * [0] id (a-zA-Z0-9_-)
 * [1] code (<=40 chars)
 * [2] name (1..160 chars)
 * [3] category
 * [4] priceCents
 * [5] taxCategory ('reduced' | 'standard' | 'exempt')
 * [6] description
 * [7] allergens
 * [8] modifierGroupIds?
 * [9] stockTuple?
 * [10] recipeRefs?
 * [11] stationOverride?
 */
export type CatalogTuple = [
  id: string,
  code: string,
  name: string,
  category: string,
  priceCents: number,
  taxCategory: 'reduced' | 'standard' | 'exempt',
  description: string,
  allergens: string,
  modifierGroupIds?: string[],
  stockTuple?: StockTuple,
  recipeRefs?: RecipeRef[],
  stationOverride?: Station,
];

export interface RawStockTuple {
  id: string;
  code: string;
  name: string;
  station: Station;
  description: string;
  onHand: number;
  par: number;
  lowAt: number;
  unit: string;
}

export function buildRawStockItem(spec: RawStockTuple): MenuItem {
  return {
    id: spec.id,
    code: spec.code,
    name: spec.name,
    category: 'stock_raw',
    description: spec.description,
    priceCents: 0,
    taxCategory: 'standard',
    station: spec.station,
    available: true,
    archived: false,
    ingredientsAllergens: 'Surovina / normativ',
    modifierGroupIds: [],
    image: null,
    imageAlt: spec.name,
    trackStock: true,
    stockOnHand: spec.onHand,
    parLevel: spec.par,
    lowStockAt: spec.lowAt,
    autoEightySixed: false,
    stockUnit: spec.unit,
    recipeIngredients: [],
  };
}

export function buildCatalogItem(row: CatalogTuple): MenuItem {
  const [
    id,
    code,
    name,
    category,
    priceCents,
    taxCategory,
    description,
    allergens,
    modifierGroupIds = [],
    stockTuple,
    recipeRefs,
    stationOverride,
  ] = row;

  const recipeIngredients: RecipeIngredient[] | undefined = recipeRefs?.map(
    ([ingredientItemId, ingredientName, quantityPerUnit, unit]) => ({
      ingredientItemId,
      ingredientName,
      quantityPerUnit,
      unit,
    })
  );

  return {
    id,
    code,
    name,
    category,
    description,
    priceCents,
    taxCategory,
    station: stationOverride ?? DEFAULT_STATION_BY_CATEGORY[category] ?? 'bar',
    available: true,
    archived: false,
    ingredientsAllergens: allergens,
    modifierGroupIds,
    image: null,
    imageAlt: name,
    trackStock: Boolean(stockTuple),
    stockOnHand: stockTuple ? stockTuple[0] : 0,
    parLevel: stockTuple ? stockTuple[1] : 0,
    lowStockAt: stockTuple ? stockTuple[2] : 0,
    autoEightySixed: Boolean(stockTuple),
    ...(stockTuple ? { stockUnit: stockTuple[3] } : {}),
    ...(recipeIngredients && recipeIngredients.length > 0 ? { recipeIngredients } : {}),
  };
}
