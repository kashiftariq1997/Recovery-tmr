export interface Settings {
  url:        string | undefined;
}

export interface ItemsWeightResponse {
  nodes: ItemWeightResponse[] | null;
}

export interface ItemWeightResponse {
  id:         string;
  weight:     number;
  weightUnit: string;
}