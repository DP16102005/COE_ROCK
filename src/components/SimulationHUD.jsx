import React, { useState, useEffect } from 'react';
import { SCENARIOS } from '../data/scenarioGenerator';
import { ALGO_DESCRIPTIONS, OPTIMIZATION_STEPS } from '../constants/algorithms';
import './SimulationHUD.css';

export default function SimulationHUD({ currentPeriod, metrics, narrativeStep }) {
    return (
        <div className="simulation-hud narrative-mode">
            {/* Real-time Ticker */}
            <div className="hud-metric-row">
                <div className="hud-metric large">
                    <span className="label">Period Impact</span>
                    <span className="value highlight">₹ {(metrics.allocatedMT * 0.35).toLocaleString()} Saved</span>
                </div>
            </div>

            {/* Story Insight Panel */}
            <div className="hud-algo-panel story-panel">
                <div className="story-insight">
                    <div className="step-tag">INSIGHT {narrativeStep.title.split('.')[0]}</div>
                    <h2>{narrativeStep.title.split('.')[1].trim()}</h2>
                    <p className="large-desc">{narrativeStep.desc}</p>
                </div>
                
                <div className="impact-cards">
                    <div className="impact-card">
                        <span className="icon">🚛</span>
                        <div className="txt">
                            <strong>Smart Sourcing</strong>
                            <span>Optimizing {metrics.activeRoutes} paths</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Plain English "Why it matters" */}
            <div className="hud-math-card simplicity-card">
                <h3><span className="icon">💡</span> Why this matters</h3>
                <p>
                    By looking ahead {6 - currentPeriod} periods, the AI identifies stock shortages 
                    <em> before they happen</em>, moving clinker when transport costs are lowest.
                </p>
            </div>
        </div>
    );
}
