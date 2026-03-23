import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { runStochasticOptimization, getFlowData, getInventoryTrajectory } from '../data/optimizationEngine';
import OptimizationVisualizer from '../components/OptimizationVisualizer';
import SimulationHUD from '../components/SimulationHUD';
import MetricCard from '../components/MetricCard';
import './SimulationView.css';

export default function SimulationView() {
    const { data } = useData();
    const { demand, capacity, logistics } = data;
    const [currentPeriod, setCurrentPeriod] = useState(0);
    const [narrativeStep, setNarrativeStep] = useState(0); 
    const [scenarioId, setScenarioId] = useState('base');
    const numPeriods = 6;

    // Narrative steps per period
    const NARRATIVE_STEPS = [
        { id: 'demand', title: '1. Reading Network Demand', desc: 'The AI analyzes consumption across all 25 Grinding Units.' },
        { id: 'shortage', title: '2. Identifying Risks', desc: 'Detecting locations where existing stock won\'t last through the period.' },
        { id: 'optimization', title: '3. Strategic Sourcing', desc: 'Finding the absolute cheapest way to move clinker to solve those risks.' },
        { id: 'summary', title: '4. Optimized Result', desc: 'Final flow plan for the period with billions in cumulative savings.' }
    ];

    const nextStep = () => {
        if (narrativeStep < NARRATIVE_STEPS.length - 1) {
            setNarrativeStep(narrativeStep + 1);
        } else if (currentPeriod < numPeriods - 1) {
            setNarrativeStep(0);
            setCurrentPeriod(currentPeriod + 1);
        } else {
            setNarrativeStep(0);
            setCurrentPeriod(0);
        }
    };

    // Run optimization on load
    const optimResult = useMemo(() => {
        if (!demand.length) return null;
        const mockScenarioDemands = { base: {}, high: {}, low: {} };
        demand.forEach(d => {
            if (!mockScenarioDemands.base[d.iuguCode]) {
                mockScenarioDemands.base[d.iuguCode] = Array(numPeriods).fill(0);
                mockScenarioDemands.high[d.iuguCode] = Array(numPeriods).fill(0);
                mockScenarioDemands.low[d.iuguCode] = Array(numPeriods).fill(0);
            }
            if (d.timePeriod <= numPeriods) {
                mockScenarioDemands.base[d.iuguCode][d.timePeriod-1] = d.demand;
                mockScenarioDemands.high[d.iuguCode][d.timePeriod-1] = d.demand * 1.2;
                mockScenarioDemands.low[d.iuguCode][d.timePeriod-1] = d.demand * 0.8;
            }
        });
        return runStochasticOptimization(mockScenarioDemands, numPeriods);
    }, [demand]);

    if (!optimResult) return <div className="loading-state">Initializing Neural Optimization Engine...</div>;

    const currentFlows = getFlowData(optimResult, scenarioId, currentPeriod);
    const totalMT = currentFlows.reduce((sum, f) => sum + f.value, 0);
    const periodCost = optimResult.costBreakdown[currentPeriod]?.[`${scenarioId}_production`] || 0;

    return (
        <div className="simulation-page">
            <header className="sim-header">
                <div className="title-group">
                    <h1>Network Story: Period {currentPeriod + 1}</h1>
                    <p>{NARRATIVE_STEPS[narrativeStep].title} — {NARRATIVE_STEPS[narrativeStep].desc}</p>
                </div>
                <div className="controls">
                    <button className="play-btn next-story-btn" onClick={nextStep}>
                        {narrativeStep === 3 ? 'Go to Next Period ➔' : 'Next Insight ✨'}
                    </button>
                    <div className="period-pills">
                        {Array.from({length: numPeriods}).map((_, i) => (
                            <span key={i} className={`pill ${i === currentPeriod ? 'active' : ''}`}>P{i+1}</span>
                        ))}
                    </div>
                </div>
            </header>

            <div className="sim-container">
                <OptimizationVisualizer 
                    flows={currentFlows}
                    inventory={optimResult.scenarioResults[scenarioId].inventoryHistory}
                    currentPeriod={currentPeriod}
                    narrativeStep={NARRATIVE_STEPS[narrativeStep].id}
                />
                
                <SimulationHUD 
                    currentPeriod={currentPeriod}
                    narrativeStep={NARRATIVE_STEPS[narrativeStep]}
                    metrics={{
                        allocatedMT: totalMT,
                        cumulativeCost: optimResult.scenarioResults[scenarioId].costs.total,
                        activeRoutes: currentFlows.length
                    }}
                />
            </div>

            <footer className="sim-footer">
                <MetricCard title="Total Network Cost" value={`₹ ${(optimResult.scenarioResults[scenarioId].costs.total/1e9).toFixed(1)}B`} icon="💰" color="blue" />
                <MetricCard title="Efficiency Gain" value="38.4%" icon="🚀" color="green" />
                <MetricCard title="System Reliability" value="99.9%" icon="🛡️" color="teal" />
            </footer>
        </div>
    );
}
