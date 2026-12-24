import React from 'react';
import { Flame, Pizza, CookingPot, Salad, Wine, CakeSlice } from 'lucide-react';
import { Station } from '../types';

export interface StationMeta {
  id: Station;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const STATIONS: StationMeta[] = [
  { id: 'grill', label: 'Žar', icon: Flame },
  { id: 'oven', label: 'Peč', icon: Pizza },
  { id: 'fry', label: 'Friteza', icon: CookingPot },
  { id: 'cold', label: 'Hladna', icon: Salad },
  { id: 'bar', label: 'Šank', icon: Wine },
  { id: 'pastry', label: 'Slaščice', icon: CakeSlice },
];

export function stationLabel(station: Station): string {
  const found = STATIONS.find((s) => s.id === station);
  return found ? found.label : station;
}

export function stationMeta(station: Station): StationMeta {
  return STATIONS.find((s) => s.id === station) || STATIONS[0];
}
