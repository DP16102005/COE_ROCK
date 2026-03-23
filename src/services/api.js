/**
 * API Service — connects React frontend to Flask backend
 * All ML model data and optimization results come from the live Python backend.
 */

const API_BASE = '/api';

async function fetchJSON(endpoint, options = {}) {
    const res = await fetch(`${API_BASE}${endpoint}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || `API error: ${res.status}`);
    }
    return res.json();
}

// ─── Health ───────────────────────────────────────────────────
export const checkHealth = () => fetchJSON('/health');

// ─── ML Model Endpoints ──────────────────────────────────────
export const getModelMetrics = () => fetchJSON('/ml/metrics');
export const getFeatureImportance = () => fetchJSON('/ml/feature-importance');
export const getPredictionAccuracy = () => fetchJSON('/ml/prediction-accuracy');
export const getRegionalAccuracy = () => fetchJSON('/ml/regional-accuracy');
export const getSamplePredictions = () => fetchJSON('/ml/predictions');
export const getModelConfig = () => fetchJSON('/ml/config');

export const makePrediction = (features) =>
    fetchJSON('/ml/predict', {
        method: 'POST',
        body: JSON.stringify({ features }),
    });

// ─── Optimization Endpoints ─────────────────────────────────
export const runOptimization = (params = {}) =>
    fetchJSON('/optimization/run', {
        method: 'POST',
        body: JSON.stringify(params),
    });

export const getOptimizationInfo = () => fetchJSON('/optimization/info');

// ─── Data Endpoints ─────────────────────────────────────────
export const getTrainingStats = () => fetchJSON('/data/training-stats');
