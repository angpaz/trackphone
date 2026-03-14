/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./components/Dashboard";
import ListingDetail from "./components/ListingDetail";
import AgentOrchestrator from "./components/AgentOrchestrator";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/listing/:encodedUrl" element={<ListingDetail />} />
        <Route path="/agents" element={<AgentOrchestrator />} />
      </Routes>
    </BrowserRouter>
  );
}
