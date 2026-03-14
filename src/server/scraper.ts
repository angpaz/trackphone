import axios from "axios";
import * as cheerio from "cheerio";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Listing } from "./db.js";

const BASE_URL = "https://www.kleinanzeigen.de";
const SEARCH_URL = `${BASE_URL}/s-handy-telekom/iphone/k0c173`;

const UPLOADS_DIR = path.join(process.cwd(), "data", "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

async function downloadImage(url: string, headers: any): Promise<string | null> {
  try {
    const hash = crypto.createHash("md5").update(url).digest("hex");
    const ext = url.split(".").pop()?.split("?")[0] || "jpg";
    const filename = `${hash}.${ext}`;
    const filepath = path.join(UPLOADS_DIR, filename);

    if (!fs.existsSync(filepath)) {
      const res = await axios.get(url, { headers, responseType: "arraybuffer", timeout: 5000 });
      fs.writeFileSync(filepath, res.data);
    }
    return `/uploads/${filename}`;
  } catch (e) {
    console.error(`Failed to download image ${url}`);
    return null;
  }
}

export async function scrapeKleinanzeigen(): Promise<Listing[]> {
  try {
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9,de;q=0.8",
      "Sec-Ch-Ua": '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
      "Sec-Ch-Ua-Mobile": "?0",
      "Sec-Ch-Ua-Platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      "Upgrade-Insecure-Requests": "1"
    };

    const response = await axios.get(SEARCH_URL, {
      headers,
      timeout: 10000,
    });

    const $ = cheerio.load(response.data);
    const basicListings: any[] = [];

    $(".aditem").each((_, element) => {
      const $el = $(element);
      
      const title = $el.find(".aditem-main--middle h2 a").text().trim();
      const urlPath = $el.find(".aditem-main--middle h2 a").attr("href");
      const url = urlPath ? `${BASE_URL}${urlPath}` : "";
      
      const priceText = $el.find(".aditem-main--middle--price-shipping--price").text().trim();
      const priceMatch = priceText.match(/\d{1,3}(?:\\.\d{3})*(?:,\d{2})?/);
      let price = 0;
      if (priceMatch) {
        price = parseInt(priceMatch[0].replace(/\\./g, "").replace(/,/g, "."), 10);
      }

      const location = $el.find(".aditem-main--top--left").text().trim().replace(/\s+/g, " ");
      const datePosted = $el.find(".aditem-main--top--right").text().trim() || "Top-Anzeige";

      let thumbUrl = $el.find(".aditem-image img").attr("src");
      if (thumbUrl && thumbUrl.startsWith("//")) thumbUrl = "https:" + thumbUrl;

      if (title && url && price > 0) {
        basicListings.push({
          title,
          url,
          price,
          location,
          date_posted: datePosted,
          thumbUrl
        });
      }
    });

    const listings: Listing[] = [];
    
    // Fetch details for each listing (limit to 10 to avoid rate limits/long scrape times)
    const listingsToScrape = basicListings.slice(0, 10);

    for (const item of listingsToScrape) {
      try {
        // Small delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 800 + Math.random() * 500));
        
        const detailResponse = await axios.get(item.url, { headers, timeout: 10000 });
        const $detail = cheerio.load(detailResponse.data);
        
        let $desc = $detail("#viewad-description-text");
        if ($desc.length === 0) {
          $desc = $detail("[itemprop='description']");
        }
        
        let description = "";
        if ($desc.length > 0) {
          const $clone = $desc.clone();
          $clone.find('br').replaceWith('\n');
          $clone.find('p, div, h1, h2, h3, h4, h5, h6').each((_, el) => {
            $detail(el).append('\n\n');
          });
          $clone.find('li').each((_, el) => {
            $detail(el).prepend('- ').append('\n');
          });
          
          description = $clone.text()
            .replace(/\n[ \t]+\n/g, '\n\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        }

        const fullText = `${item.title} ${description}`;

        // Extract Model
        const modelMatch = fullText.match(/iPhone\s+(1[1-7]|X[R|S]?|SE|\d)\s*(Pro\s*Max|Pro|Plus|Mini)?/i);
        const model = modelMatch ? modelMatch[0].trim() : undefined;

        // Extract Storage
        const storageMatch = fullText.match(/(\d{2,4})\s*(GB|TB)/i);
        const storage = storageMatch ? storageMatch[0].replace(/\s+/g, "").toUpperCase() : undefined;

        // Extract Condition
        const conditionMatch = fullText.match(/(Neu|Wie neu|Gebraucht|Defekt|OVP|Top Zustand|Sehr gut|Hervorragend)/i);
        const condition = conditionMatch ? conditionMatch[0].trim() : undefined;

        // Extract Images
        const formatImageUrl = (src: string | undefined) => {
          if (!src) return null;
          return src.startsWith("//") ? `https:${src}` : src;
        };

        let imageUrls: string[] = [];
        $detail(".galleryimage-element img").each((_, img) => {
          const src = formatImageUrl($(img).attr("src") || $(img).attr("data-src"));
          if (src) imageUrls.push(src);
        });

        if (imageUrls.length === 0) {
          const src = formatImageUrl($detail("#viewad-image").attr("src"));
          if (src) imageUrls.push(src);
        }

        if (imageUrls.length === 0 && item.thumbUrl) {
          const src = formatImageUrl(item.thumbUrl);
          if (src) imageUrls.push(src);
        }

        // Deduplicate images
        imageUrls = [...new Set(imageUrls)];

        const downloadedImages: string[] = [];
        for (const imgUrl of imageUrls) {
          const localPath = await downloadImage(imgUrl, headers);
          if (localPath) downloadedImages.push(localPath);
        }

        console.log(`Scraped Detail for ${item.title} with ${downloadedImages.length} images`);

        listings.push({
          ...item,
          model,
          storage,
          condition,
          description,
          images: downloadedImages
        });
      } catch (err) {
        console.error(`Failed to scrape details for ${item.url}`, err);
        listings.push({ ...item, description: "", images: [] });
      }
    }

    return listings;
  } catch (error) {
    console.error("Error scraping kleinanzeigen:", error);
    throw error;
  }
}
