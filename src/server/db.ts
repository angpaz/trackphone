import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(process.cwd(), "data");
if (!fs.existsSync(dbPath)) {
  fs.mkdirSync(dbPath, { recursive: true });
}

const db = new Database(path.join(dbPath, "listings.db"));

export interface Listing {
  url: string;
  title: string;
  price: number;
  location: string;
  date_posted: string;
  scraped_at?: string;
  model?: string;
  storage?: string;
  condition?: string;
  description?: string;
  images?: string[];
}

export function setupDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS listings (
      url TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      price INTEGER NOT NULL,
      location TEXT NOT NULL,
      date_posted TEXT NOT NULL,
      scraped_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      model TEXT,
      storage TEXT,
      condition TEXT,
      description TEXT,
      images TEXT
    )
  `);

  // Add columns if they don't exist (for existing databases)
  try { db.exec("ALTER TABLE listings ADD COLUMN model TEXT"); } catch (e) {}
  try { db.exec("ALTER TABLE listings ADD COLUMN storage TEXT"); } catch (e) {}
  try { db.exec("ALTER TABLE listings ADD COLUMN condition TEXT"); } catch (e) {}
  try { db.exec("ALTER TABLE listings ADD COLUMN description TEXT"); } catch (e) {}
  try { db.exec("ALTER TABLE listings ADD COLUMN images TEXT"); } catch (e) {}
}

export function insertListings(listings: Listing[]) {
  const insert = db.prepare(`
    INSERT INTO listings (url, title, price, location, date_posted, model, storage, condition, description, images)
    VALUES (@url, @title, @price, @location, @date_posted, @model, @storage, @condition, @description, @images)
    ON CONFLICT(url) DO UPDATE SET
      price = excluded.price,
      title = excluded.title,
      model = excluded.model,
      storage = excluded.storage,
      condition = excluded.condition,
      description = excluded.description,
      images = excluded.images,
      scraped_at = CURRENT_TIMESTAMP
  `);

  const insertMany = db.transaction((items: Listing[]) => {
    for (const item of items) {
      insert.run({
        ...item,
        model: item.model || null,
        storage: item.storage || null,
        condition: item.condition || null,
        description: item.description || null,
        images: item.images ? JSON.stringify(item.images) : null
      });
    }
  });

  insertMany(listings);
}

export function getListings(filters?: { minPrice?: number; maxPrice?: number; location?: string; model?: string }): Listing[] {
  let query = "SELECT * FROM listings WHERE 1=1";
  const params: any = {};

  if (filters?.minPrice !== undefined) {
    query += " AND price >= @minPrice";
    params.minPrice = filters.minPrice;
  }
  if (filters?.maxPrice !== undefined) {
    query += " AND price <= @maxPrice";
    params.maxPrice = filters.maxPrice;
  }
  if (filters?.location) {
    query += " AND location LIKE @location";
    params.location = `%${filters.location}%`;
  }
  if (filters?.model) {
    query += " AND (model LIKE @model OR title LIKE @model)";
    params.model = `%${filters.model}%`;
  }

  query += " ORDER BY scraped_at DESC";

  const results = db.prepare(query).all(params) as any[];
  return results.map(r => ({
    ...r,
    images: r.images ? JSON.parse(r.images) : []
  })) as Listing[];
}

export function getListingByUrl(url: string): Listing | undefined {
  const result = db.prepare("SELECT * FROM listings WHERE url = ?").get(url) as any;
  if (!result) return undefined;
  return {
    ...result,
    images: result.images ? JSON.parse(result.images) : []
  } as Listing;
}
