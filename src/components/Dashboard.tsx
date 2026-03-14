import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Search, RefreshCw, Smartphone, TrendingDown, AlertCircle, ChevronLeft, ChevronRight, Bot } from "lucide-react";
import { Listing, FilterState } from "../types";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
} from "recharts";

export default function Dashboard() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>({
    minPrice: "",
    maxPrice: "",
    location: "",
    model: "",
  });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const fetchListings = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (filters.minPrice) query.append("minPrice", filters.minPrice);
      if (filters.maxPrice) query.append("maxPrice", filters.maxPrice);
      if (filters.location) query.append("location", filters.location);
      if (filters.model) query.append("model", filters.model);

      const res = await fetch(`/api/listings?${query.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch listings");
      const data = await res.json();
      setListings(data);
      setCurrentPage(1);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchListings();
  }, [filters]);

  const handleScrape = async () => {
    setScraping(true);
    setError(null);
    try {
      const res = await fetch("/api/scrape", { method: "POST" });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Scraping failed");
      }
      await fetchListings();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setScraping(false);
    }
  };

  const avgPrice = useMemo(() => {
    if (listings.length === 0) return 0;
    const total = listings.reduce((sum, item) => sum + item.price, 0);
    return Math.round(total / listings.length);
  }, [listings]);

  const modelAverages = useMemo(() => {
    const sums: Record<string, { total: number; count: number }> = {};
    listings.forEach((l) => {
      const model = l.model || "Unknown";
      if (!sums[model]) sums[model] = { total: 0, count: 0 };
      sums[model].total += l.price;
      sums[model].count += 1;
    });
    const avgs: Record<string, number> = {};
    for (const model in sums) {
      avgs[model] = Math.round(sums[model].total / sums[model].count);
    }
    return avgs;
  }, [listings]);

  const potentialDealsCount = useMemo(() => {
    return listings.filter((l) => {
      const model = l.model || "Unknown";
      const modelAvg = modelAverages[model];
      return modelAvg && l.price < modelAvg * 0.8;
    }).length;
  }, [listings, modelAverages]);

  const priceDistribution = useMemo(() => {
    const bins: Record<string, number> = {};
    listings.forEach((item) => {
      const bin = Math.floor(item.price / 100) * 100;
      const label = `${bin}-${bin + 99}€`;
      bins[label] = (bins[label] || 0) + 1;
    });
    return Object.entries(bins)
      .map(([name, count]) => ({ name, count, sortKey: parseInt(name) }))
      .sort((a, b) => a.sortKey - b.sortKey);
  }, [listings]);

  const scatterData = useMemo(() => {
    return listings.map((item, index) => ({
      x: index, // Using index as a proxy for time since date_posted is a relative string like "Heute, 10:00"
      y: item.price,
      name: item.title,
      date: item.date_posted,
    }));
  }, [listings]);

  const totalPages = Math.ceil(listings.length / itemsPerPage);
  const currentListings = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return listings.slice(start, start + itemsPerPage);
  }, [listings, currentPage, itemsPerPage]);

  return (
    <div className="flex h-screen bg-neutral-100 font-sans text-neutral-900 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-neutral-200 flex flex-col">
        <div className="p-6 border-b border-neutral-200">
          <div className="flex items-center gap-3 text-indigo-600 mb-2">
            <Smartphone size={28} />
            <h1 className="text-xl font-bold tracking-tight text-neutral-900">iPhone Tracker</h1>
          </div>
          <p className="text-sm text-neutral-500 mb-4">Kleinanzeigen Market Overview</p>
          <Link to="/agents" className="flex items-center justify-center gap-2 w-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 py-2.5 px-4 rounded-xl font-medium transition-colors border border-indigo-100">
            <Bot size={18} />
            Agent Orchestrator
          </Link>
        </div>

        <div className="p-6 flex-1 overflow-y-auto">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-500 mb-4">Filters</h2>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Min Price (€)</label>
              <input
                type="number"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                placeholder="0"
                value={filters.minPrice}
                onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Max Price (€)</label>
              <input
                type="number"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                placeholder="2000"
                value={filters.maxPrice}
                onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Model</label>
              <div className="relative">
                <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                <input
                  type="text"
                  className="w-full pl-9 pr-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  placeholder="e.g. iPhone 13 Pro..."
                  value={filters.model}
                  onChange={(e) => setFilters({ ...filters, model: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Location</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                <input
                  type="text"
                  className="w-full pl-9 pr-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  placeholder="Berlin..."
                  value={filters.location}
                  onChange={(e) => setFilters({ ...filters, location: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-neutral-200">
          <button
            onClick={handleScrape}
            disabled={scraping}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-3 px-4 rounded-xl font-medium transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
          >
            <RefreshCw size={18} className={scraping ? "animate-spin" : ""} />
            {scraping ? "Scraping Data..." : "Fetch Latest Data"}
          </button>
          {error && (
            <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <div className="p-8 overflow-y-auto flex-1">
          {/* Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100">
              <p className="text-sm font-medium text-neutral-500 mb-1">Total Listings</p>
              <p className="text-3xl font-bold text-neutral-900">{listings.length}</p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100">
              <p className="text-sm font-medium text-neutral-500 mb-1">Average Market Price</p>
              <p className="text-3xl font-bold text-neutral-900">{avgPrice > 0 ? `€${avgPrice}` : "-"}</p>
            </div>
            <div className="bg-emerald-50 p-6 rounded-2xl shadow-sm border border-emerald-100">
              <div className="flex items-center gap-2 mb-1">
                <TrendingDown size={16} className="text-emerald-600" />
                <p className="text-sm font-medium text-emerald-700">Potential Deals</p>
              </div>
              <p className="text-3xl font-bold text-emerald-700">
                {potentialDealsCount}
              </p>
              <p className="text-xs text-emerald-600 mt-1">20% below model average</p>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 h-80 flex flex-col">
              <h3 className="text-base font-semibold text-neutral-900 mb-4">Price Distribution</h3>
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={priceDistribution}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#737373' }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#737373' }} />
                    <Tooltip 
                      cursor={{ fill: '#f5f5f5' }}
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    />
                    <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 h-80 flex flex-col">
              <h3 className="text-base font-semibold text-neutral-900 mb-4">Price vs Recency</h3>
              <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
                    <XAxis type="number" dataKey="x" name="Recency" hide />
                    <YAxis type="number" dataKey="y" name="Price" unit="€" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#737373' }} />
                    <ZAxis type="category" dataKey="name" name="Title" />
                    <Tooltip 
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-white p-3 rounded-lg shadow-md border border-neutral-100 max-w-xs">
                              <p className="font-medium text-sm text-neutral-900 truncate">{data.name}</p>
                              <p className="text-indigo-600 font-bold mt-1">€{data.y}</p>
                              <p className="text-xs text-neutral-500 mt-1">{data.date}</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Scatter data={scatterData} fill="#818cf8" fillOpacity={0.6} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-100 overflow-hidden flex flex-col">
            <div className="p-6 border-b border-neutral-100">
              <h3 className="text-base font-semibold text-neutral-900">Recent Listings</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-neutral-50 text-neutral-500">
                  <tr>
                    <th className="px-6 py-3 font-medium">Image</th>
                    <th className="px-6 py-3 font-medium">Title</th>
                    <th className="px-6 py-3 font-medium">Model</th>
                    <th className="px-6 py-3 font-medium">Storage</th>
                    <th className="px-6 py-3 font-medium">Condition</th>
                    <th className="px-6 py-3 font-medium">Price</th>
                    <th className="px-6 py-3 font-medium">Location</th>
                    <th className="px-6 py-3 font-medium">Date Posted</th>
                    <th className="px-6 py-3 font-medium text-right sticky right-0 bg-neutral-50 z-10 shadow-[-10px_0_15px_-3px_rgba(0,0,0,0.05)]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-8 text-center text-neutral-500">
                        Loading listings...
                      </td>
                    </tr>
                  ) : currentListings.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-8 text-center text-neutral-500">
                        No listings found. Try adjusting your filters or fetch latest data.
                      </td>
                    </tr>
                  ) : (
                    currentListings.map((listing) => {
                      const model = listing.model || "Unknown";
                      const modelAvg = modelAverages[model];
                      const isDeal = modelAvg ? listing.price < modelAvg * 0.8 : false;
                      
                      return (
                        <tr key={listing.url} className="hover:bg-neutral-50 transition-colors group">
                          <td className="px-6 py-4">
                            {listing.images && listing.images.length > 0 ? (
                              <img src={listing.images[0]} alt="Thumbnail" className="w-12 h-12 object-cover rounded-lg border border-neutral-200" />
                            ) : (
                              <div className="w-12 h-12 bg-neutral-100 rounded-lg flex items-center justify-center text-neutral-400 border border-neutral-200">
                                <Smartphone size={20} />
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-4 max-w-xs">
                            <div className="flex items-center gap-2">
                              {isDeal && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800 shrink-0">
                                  Deal
                                </span>
                              )}
                              <span className="font-medium text-neutral-900 truncate" title={listing.title}>{listing.title}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-neutral-700">{listing.model || "-"}</td>
                          <td className="px-6 py-4 text-neutral-700">{listing.storage || "-"}</td>
                          <td className="px-6 py-4 text-neutral-700">{listing.condition || "-"}</td>
                          <td className="px-6 py-4 font-bold text-neutral-900">€{listing.price}</td>
                          <td className="px-6 py-4 text-neutral-500">{listing.location}</td>
                          <td className="px-6 py-4 text-neutral-500">{listing.date_posted}</td>
                          <td className="px-6 py-4 text-right whitespace-nowrap sticky right-0 bg-white group-hover:bg-neutral-50 transition-colors shadow-[-10px_0_15px_-3px_rgba(0,0,0,0.05)]">
                            <Link
                              to={`/listing/${encodeURIComponent(listing.url)}`}
                              className="text-indigo-600 hover:text-indigo-800 font-medium text-sm"
                            >
                              Details &rarr;
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            
            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-neutral-100 flex items-center justify-between bg-white">
                <p className="text-sm text-neutral-500">
                  Showing <span className="font-medium">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium">{Math.min(currentPage * itemsPerPage, listings.length)}</span> of <span className="font-medium">{listings.length}</span> results
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1 rounded-md border border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1 rounded-md border border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
