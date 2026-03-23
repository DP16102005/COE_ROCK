import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { DataProvider } from './context/DataContext';
import Sidebar from './components/Sidebar';
import Overview from './pages/Overview';
import DemandAnalysis from './pages/DemandAnalysis';
import CapacityPlanning from './pages/CapacityPlanning';
import LogisticsOptimization from './pages/LogisticsOptimization';
import LiveTracking from './pages/LiveTracking';
import PerformanceMetrics from './pages/PerformanceMetrics';
import InventoryAnalysis from './pages/InventoryAnalysis';
import GeographicAnalysis from './pages/GeographicAnalysis';
import StochasticOptimization from './pages/StochasticOptimization';
import ScenarioAnalysis from './pages/ScenarioAnalysis';
import SimulationView from './pages/SimulationView';

export default function App() {
    return (
        <DataProvider>
            <div className="app-layout">
                <Sidebar />
                <main className="main-content">
                    <Routes>
                        <Route path="/" element={<Overview />} />
                        <Route path="/demand" element={<DemandAnalysis />} />
                        <Route path="/capacity" element={<CapacityPlanning />} />
                        <Route path="/logistics" element={<LogisticsOptimization />} />
                        <Route path="/tracking" element={<LiveTracking />} />
                        <Route path="/performance" element={<PerformanceMetrics />} />
                        <Route path="/inventory" element={<InventoryAnalysis />} />
                        <Route path="/geography" element={<GeographicAnalysis />} />
                        <Route path="/optimization" element={<StochasticOptimization />} />
                        <Route path="/scenarios" element={<ScenarioAnalysis />} />
                        <Route path="/simulation" element={<SimulationView />} />
                    </Routes>
                </main>
            </div>
        </DataProvider>
    );
}
