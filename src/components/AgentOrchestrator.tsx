import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Bot, Search, FileText, MessageSquare, CheckCircle2, XCircle, Play, Loader2 } from "lucide-react";
import { Listing } from "../types";
import { GoogleGenAI, Type } from "@google/genai";

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type AgentStep = "idle" | "scouting" | "evaluating" | "negotiating" | "done";

interface EvaluatedDeal extends Listing {
  evaluationReasoning?: string;
  isGoodDeal?: boolean;
  negotiationMessage?: string;
}

export default function AgentOrchestrator() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<AgentStep>("idle");
  const [logs, setLogs] = useState<{ agent: string; message: string; time: string }[]>([]);
  
  const [scoutedDeals, setScoutedDeals] = useState<EvaluatedDeal[]>([]);
  const [evaluatedDeals, setEvaluatedDeals] = useState<EvaluatedDeal[]>([]);
  const [negotiationDeals, setNegotiationDeals] = useState<EvaluatedDeal[]>([]);

  useEffect(() => {
    const fetchListings = async () => {
      try {
        const res = await fetch("/api/listings");
        const data = await res.json();
        setListings(data);
      } catch (err) {
        console.error("Failed to fetch listings", err);
      } finally {
        setLoading(false);
      }
    };
    fetchListings();
  }, []);

  const addLog = (agent: string, message: string) => {
    setLogs((prev) => [...prev, { agent, message, time: new Date().toLocaleTimeString() }]);
  };

  const startOrchestration = async () => {
    if (listings.length === 0) return;
    
    setStep("scouting");
    setLogs([]);
    setScoutedDeals([]);
    setEvaluatedDeals([]);
    setNegotiationDeals([]);

    addLog("System", "Orchestration started.");
    
    // --- SCOUT AGENT ---
    addLog("Scout Agent", "Analyzing database for potential deals based on model averages...");
    
    // Calculate model averages
    const sums: Record<string, { total: number; count: number }> = {};
    listings.forEach((l) => {
      const model = l.model || "Unknown";
      if (!sums[model]) sums[model] = { total: 0, count: 0 };
      sums[model].total += l.price;
      sums[model].count += 1;
    });
    
    const modelAverages: Record<string, number> = {};
    for (const model in sums) {
      modelAverages[model] = Math.round(sums[model].total / sums[model].count);
    }

    // Find deals > 15% below average
    const deals = listings.filter((l) => {
      const model = l.model || "Unknown";
      const avg = modelAverages[model];
      return avg && l.price < avg * 0.85;
    });

    // Sort by biggest discount percentage
    deals.sort((a, b) => {
      const aAvg = modelAverages[a.model || "Unknown"];
      const bAvg = modelAverages[b.model || "Unknown"];
      const aDiscount = (aAvg - a.price) / aAvg;
      const bDiscount = (bAvg - b.price) / bAvg;
      return bDiscount - aDiscount;
    });

    // Take top 3 to avoid hitting rate limits too hard
    const topDeals = deals.slice(0, 3);
    setScoutedDeals(topDeals);
    addLog("Scout Agent", `Found ${topDeals.length} highly promising deals out of ${deals.length} candidates.`);

    if (topDeals.length === 0) {
      addLog("System", "No deals found to evaluate. Stopping.");
      setStep("done");
      return;
    }

    // --- EVALUATOR AGENT ---
    setStep("evaluating");
    addLog("Evaluator Agent", "Reading descriptions and checking for red flags (defects, iCloud locks, etc.)...");
    
    const evaluated: EvaluatedDeal[] = [];
    
    for (const deal of topDeals) {
      try {
        addLog("Evaluator Agent", `Evaluating: ${deal.title} (€${deal.price})`);
        
        const prompt = `
          You are an expert iPhone buyer. Evaluate this listing to decide if it's a safe and good deal.
          Title: ${deal.title}
          Price: €${deal.price}
          Condition: ${deal.condition || "Unknown"}
          Description: ${deal.description || "None"}
          
          Look for red flags like:
          - Screen cracks or deep scratches
          - iCloud lock / Activation lock
          - Broken FaceID or cameras
          - Battery health below 80%
          - "Defekt" or "Bastler" (broken/for parts)
          
          Respond in JSON format with two fields:
          - "isGoodDeal": boolean (true if safe to buy, false if there are red flags)
          - "reasoning": string (short 1-2 sentence explanation of your decision)
        `;

        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isGoodDeal: { type: Type.BOOLEAN },
                reasoning: { type: Type.STRING }
              },
              required: ["isGoodDeal", "reasoning"]
            }
          }
        });

        const result = JSON.parse(response.text || "{}");
        evaluated.push({
          ...deal,
          isGoodDeal: result.isGoodDeal,
          evaluationReasoning: result.reasoning
        });
        
        addLog("Evaluator Agent", `Decision for ${deal.title}: ${result.isGoodDeal ? "GO" : "NO GO"} - ${result.reasoning}`);
      } catch (err) {
        console.error("Evaluation failed", err);
        addLog("Evaluator Agent", `Failed to evaluate ${deal.title} due to an error.`);
      }
    }
    
    setEvaluatedDeals(evaluated);
    const goodDeals = evaluated.filter(d => d.isGoodDeal);

    if (goodDeals.length === 0) {
      addLog("System", "No deals passed the evaluation. Stopping.");
      setStep("done");
      return;
    }

    // --- NEGOTIATOR AGENT ---
    setStep("negotiating");
    addLog("Negotiator Agent", `Drafting negotiation messages for ${goodDeals.length} approved deals...`);
    
    const negotiated: EvaluatedDeal[] = [];
    
    for (const deal of goodDeals) {
      try {
        addLog("Negotiator Agent", `Drafting message for: ${deal.title}`);
        
        const targetPrice = Math.round(deal.price * 0.9); // Try to get 10% off
        
        const prompt = `
          You are a polite, friendly buyer on Kleinanzeigen (German classifieds).
          Draft a short, friendly message in German to the seller of this iPhone.
          
          Title: ${deal.title}
          Listed Price: €${deal.price}
          Target Price: €${targetPrice}
          
          The message should:
          - Be polite (use "Hallo" or "Guten Tag")
          - Ask if the device is still available
          - Offer the Target Price (€${targetPrice}) if they can ship it or for pickup today
          - Be concise (max 3-4 sentences)
        `;

        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: prompt,
        });

        negotiated.push({
          ...deal,
          negotiationMessage: response.text?.trim()
        });
        
        addLog("Negotiator Agent", `Message drafted for ${deal.title}.`);
      } catch (err) {
        console.error("Negotiation failed", err);
        addLog("Negotiator Agent", `Failed to draft message for ${deal.title}.`);
      }
    }
    
    setNegotiationDeals(negotiated);
    setStep("done");
    addLog("System", "Orchestration complete.");
  };

  if (loading) {
    return <div className="p-8 text-center text-neutral-500">Loading database...</div>;
  }

  return (
    <div className="min-h-screen bg-neutral-50 font-sans text-neutral-900 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-neutral-200 px-8 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <Link to="/" className="p-2 hover:bg-neutral-100 rounded-full transition-colors text-neutral-500">
            <ArrowLeft size={20} />
          </Link>
          <div className="flex items-center gap-2 text-indigo-600">
            <Bot size={24} />
            <h1 className="text-xl font-bold tracking-tight text-neutral-900">Agent Orchestrator</h1>
          </div>
        </div>
        <button
          onClick={startOrchestration}
          disabled={step !== "idle" && step !== "done"}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2 px-4 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {step !== "idle" && step !== "done" ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Play size={18} />
          )}
          {step === "idle" || step === "done" ? "Start Agents" : "Agents Working..."}
        </button>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Main Content - Kanban Board */}
        <main className="flex-1 p-8 overflow-x-auto">
          <div className="flex gap-6 h-full min-w-max">
            
            {/* Column 1: Scout */}
            <div className="w-80 flex flex-col bg-neutral-100/50 rounded-2xl border border-neutral-200 overflow-hidden">
              <div className="p-4 border-b border-neutral-200 bg-white flex items-center gap-2">
                <Search size={18} className="text-blue-500" />
                <h2 className="font-semibold">1. Scout Agent</h2>
                {step === "scouting" && <Loader2 size={14} className="animate-spin ml-auto text-blue-500" />}
              </div>
              <div className="p-4 flex-1 overflow-y-auto space-y-4">
                {scoutedDeals.length === 0 && step !== "scouting" && (
                  <p className="text-sm text-neutral-400 text-center mt-4">Waiting for deals...</p>
                )}
                {scoutedDeals.map((deal, i) => (
                  <div key={i} className="bg-white p-4 rounded-xl shadow-sm border border-neutral-200">
                    <p className="font-medium text-sm line-clamp-2 mb-2">{deal.title}</p>
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-bold text-indigo-600">€{deal.price}</span>
                      <span className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-md font-medium">Candidate</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Column 2: Evaluator */}
            <div className="w-96 flex flex-col bg-neutral-100/50 rounded-2xl border border-neutral-200 overflow-hidden">
              <div className="p-4 border-b border-neutral-200 bg-white flex items-center gap-2">
                <FileText size={18} className="text-purple-500" />
                <h2 className="font-semibold">2. Evaluator Agent</h2>
                {step === "evaluating" && <Loader2 size={14} className="animate-spin ml-auto text-purple-500" />}
              </div>
              <div className="p-4 flex-1 overflow-y-auto space-y-4">
                {evaluatedDeals.length === 0 && step !== "evaluating" && (
                  <p className="text-sm text-neutral-400 text-center mt-4">Waiting for evaluation...</p>
                )}
                {evaluatedDeals.map((deal, i) => (
                  <div key={i} className={`bg-white p-4 rounded-xl shadow-sm border ${deal.isGoodDeal ? 'border-emerald-200' : 'border-red-200'}`}>
                    <div className="flex items-start justify-between mb-2">
                      <p className="font-medium text-sm line-clamp-2 pr-4">{deal.title}</p>
                      {deal.isGoodDeal ? (
                        <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle size={18} className="text-red-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 bg-neutral-50 p-2 rounded-md mb-2">
                      {deal.evaluationReasoning}
                    </p>
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-neutral-900">€{deal.price}</span>
                      <span className={`text-xs px-2 py-1 rounded-md font-medium ${deal.isGoodDeal ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                        {deal.isGoodDeal ? 'Approved' : 'Rejected'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Column 3: Negotiator */}
            <div className="w-96 flex flex-col bg-neutral-100/50 rounded-2xl border border-neutral-200 overflow-hidden">
              <div className="p-4 border-b border-neutral-200 bg-white flex items-center gap-2">
                <MessageSquare size={18} className="text-emerald-500" />
                <h2 className="font-semibold">3. Negotiator Agent</h2>
                {step === "negotiating" && <Loader2 size={14} className="animate-spin ml-auto text-emerald-500" />}
              </div>
              <div className="p-4 flex-1 overflow-y-auto space-y-4">
                {negotiationDeals.length === 0 && step !== "negotiating" && (
                  <p className="text-sm text-neutral-400 text-center mt-4">Waiting for approved deals...</p>
                )}
                {negotiationDeals.map((deal, i) => (
                  <div key={i} className="bg-white p-4 rounded-xl shadow-sm border border-emerald-200">
                    <p className="font-medium text-sm line-clamp-1 mb-2">{deal.title}</p>
                    <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100 relative">
                      <p className="text-xs text-emerald-900 whitespace-pre-wrap font-medium">
                        {deal.negotiationMessage}
                      </p>
                    </div>
                    <div className="mt-3 flex justify-end">
                      <a 
                        href={deal.url} 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-md font-medium transition-colors"
                      >
                        Open Listing &rarr;
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </main>

        {/* Sidebar - Agent Logs */}
        <aside className="w-80 bg-white border-l border-neutral-200 flex flex-col">
          <div className="p-4 border-b border-neutral-200">
            <h2 className="font-semibold text-neutral-900">Agent Activity Log</h2>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {logs.length === 0 ? (
              <p className="text-sm text-neutral-400 text-center mt-4">No activity yet.</p>
            ) : (
              logs.map((log, i) => (
                <div key={i} className="text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium text-neutral-500">{log.time}</span>
                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                      log.agent === 'System' ? 'bg-neutral-100 text-neutral-700' :
                      log.agent === 'Scout Agent' ? 'bg-blue-100 text-blue-700' :
                      log.agent === 'Evaluator Agent' ? 'bg-purple-100 text-purple-700' :
                      'bg-emerald-100 text-emerald-700'
                    }`}>
                      {log.agent}
                    </span>
                  </div>
                  <p className="text-neutral-700 leading-snug">{log.message}</p>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
