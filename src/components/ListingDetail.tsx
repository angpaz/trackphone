import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, MapPin, Calendar, HardDrive, Smartphone, Activity } from "lucide-react";
import { Listing } from "../types";

export default function ListingDetail() {
  const { encodedUrl } = useParams();
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        if (!encodedUrl) return;
        const url = decodeURIComponent(encodedUrl);
        const res = await fetch(`/api/listings/detail?url=${encodeURIComponent(url)}`);
        if (!res.ok) throw new Error("Failed to fetch listing details");
        const data = await res.json();
        setListing(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [encodedUrl]);

  if (loading) return <div className="p-8 text-center text-neutral-500">Loading details...</div>;
  if (error || !listing) return <div className="p-8 text-center text-red-500">{error || "Listing not found"}</div>;

  return (
    <div className="min-h-screen bg-neutral-50 p-8 font-sans text-neutral-900">
      <div className="max-w-4xl mx-auto">
        <Link to="/" className="inline-flex items-center gap-2 text-indigo-600 hover:text-indigo-800 mb-6 font-medium">
          <ArrowLeft size={18} /> Back to Dashboard
        </Link>

        <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 overflow-hidden">
          <div className="p-8 border-b border-neutral-100">
            <div className="flex justify-between items-start gap-4">
              <h1 className="text-2xl font-bold text-neutral-900 leading-tight">{listing.title}</h1>
              <div className="text-3xl font-bold text-indigo-600 shrink-0">€{listing.price}</div>
            </div>

            <div className="flex flex-wrap gap-4 mt-6 text-sm text-neutral-600">
              <div className="flex items-center gap-1.5"><MapPin size={16} /> {listing.location}</div>
              <div className="flex items-center gap-1.5"><Calendar size={16} /> {listing.date_posted}</div>
            </div>
          </div>

          <div className="p-8 bg-neutral-50 border-b border-neutral-100 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-4 rounded-xl border border-neutral-200 flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg"><Smartphone size={20} /></div>
              <div>
                <p className="text-xs text-neutral-500 font-medium uppercase tracking-wider">Model</p>
                <p className="font-semibold text-neutral-900">{listing.model || "Unknown"}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg"><HardDrive size={20} /></div>
              <div>
                <p className="text-xs text-neutral-500 font-medium uppercase tracking-wider">Storage</p>
                <p className="font-semibold text-neutral-900">{listing.storage || "Unknown"}</p>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-neutral-200 flex items-center gap-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg"><Activity size={20} /></div>
              <div>
                <p className="text-xs text-neutral-500 font-medium uppercase tracking-wider">Condition</p>
                <p className="font-semibold text-neutral-900">{listing.condition || "Unknown"}</p>
              </div>
            </div>
          </div>

          {listing.images && listing.images.length > 0 && (
            <div className="p-8 border-b border-neutral-100">
              <h2 className="text-lg font-semibold text-neutral-900 mb-4">Gallery</h2>
              <div className="flex overflow-x-auto gap-4 pb-4 snap-x">
                {listing.images.map((img, idx) => (
                  <img 
                    key={idx} 
                    src={img} 
                    alt={`Gallery ${idx + 1}`} 
                    className="h-64 w-auto object-cover rounded-xl border border-neutral-200 snap-center shrink-0" 
                  />
                ))}
              </div>
            </div>
          )}

          <div className="p-8">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4">Description</h2>
            <div className="prose prose-neutral max-w-none whitespace-pre-wrap text-neutral-700">
              {listing.description || "No description available."}
            </div>
          </div>

          <div className="p-8 bg-neutral-50 border-t border-neutral-100 flex justify-end">
            <a
              href={listing.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-medium transition-colors"
            >
              View on Kleinanzeigen <ExternalLink size={18} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
