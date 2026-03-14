import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { setupDatabase, getListings, insertListings, getListingByUrl } from "./src/server/db.js";
import { scrapeKleinanzeigen } from "./src/server/scraper.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Serve uploaded images
  const uploadsDir = path.join(process.cwd(), "data", "uploads");
  app.use("/uploads", express.static(uploadsDir));

  // Initialize DB
  setupDatabase();

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/listings", (req, res) => {
    try {
      const { minPrice, maxPrice, location, model } = req.query;
      const listings = getListings({
        minPrice: minPrice ? parseInt(minPrice as string) : undefined,
        maxPrice: maxPrice ? parseInt(maxPrice as string) : undefined,
        location: location as string,
        model: model as string,
      });
      res.json(listings);
    } catch (error) {
      console.error("Error fetching listings:", error);
      res.status(500).json({ error: "Failed to fetch listings" });
    }
  });

  app.get("/api/listings/detail", (req, res) => {
    try {
      const url = req.query.url as string;
      if (!url) {
        return res.status(400).json({ error: "URL is required" });
      }
      const listing = getListingByUrl(url);
      if (!listing) {
        return res.status(404).json({ error: "Listing not found" });
      }
      res.json(listing);
    } catch (error) {
      console.error("Error fetching listing detail:", error);
      res.status(500).json({ error: "Failed to fetch listing detail" });
    }
  });

  app.post("/api/scrape", async (req, res) => {
    try {
      const listings = await scrapeKleinanzeigen();
      if (listings.length > 0) {
        insertListings(listings);
      }
      res.json({ success: true, count: listings.length });
    } catch (error) {
      console.error("Scraping failed:", error);
      res.status(500).json({ error: "Failed to scrape data" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
