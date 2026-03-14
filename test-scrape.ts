import axios from "axios";
import * as cheerio from "cheerio";

async function run() {
  const url = 'https://www.kleinanzeigen.de/s-handy-telekom/iphone/k0c173';
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,de;q=0.8",
  };
  const res = await axios.get(url, { headers });
  const $ = cheerio.load(res.data);
  const firstListingUrl = 'https://www.kleinanzeigen.de' + $('.aditem-main--middle h2 a').first().attr('href');
  console.log('Fetching:', firstListingUrl);
  
  const detailRes = await axios.get(firstListingUrl, { headers });
  const $detail = cheerio.load(detailRes.data);
  
  console.log('viewad-image src:', $detail('#viewad-image').attr('src'));
  console.log('galleryimage-element img count:', $detail('.galleryimage-element img').length);
  
  const imgs: any[] = [];
  $detail('.galleryimage-element img').each((_, img) => {
    imgs.push($detail(img).attr('src') || $detail(img).attr('data-src'));
  });
  console.log('gallery images:', imgs);
  
  // Let's also look at other potential selectors
  const altImgs: any[] = [];
  $detail('#viewad-slider img').each((_, img) => {
    altImgs.push($detail(img).attr('src') || $detail(img).attr('data-src'));
  });
  console.log('viewad-slider imgs:', altImgs);
  
  const altImgs2: any[] = [];
  $detail('.imagebox-thumbnail img').each((_, img) => {
    altImgs2.push($detail(img).attr('src') || $detail(img).attr('data-src'));
  });
  console.log('imagebox-thumbnail imgs:', altImgs2);

  const altImgs3: any[] = [];
  $detail('img').each((_, img) => {
    const src = $detail(img).attr('src') || $detail(img).attr('data-src');
    if (src && src.includes('imagebox')) {
        altImgs3.push(src);
    }
  });
  console.log('all imagebox imgs:', altImgs3);
}
run();
