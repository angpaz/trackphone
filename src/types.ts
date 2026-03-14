export interface Listing {
  url: string;
  title: string;
  price: number;
  location: string;
  date_posted: string;
  scraped_at: string;
  model?: string;
  storage?: string;
  condition?: string;
  description?: string;
  images?: string[];
}

export interface FilterState {
  minPrice: string;
  maxPrice: string;
  location: string;
  model: string;
}
