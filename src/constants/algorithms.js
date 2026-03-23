export const ALGO_DESCRIPTIONS = {
    LP: {
        title: "Linear Programming (Simplex/Interior Point)",
        desc: "The core engine uses LP to find the absolute minimum of the cost function subject to linear constraints. This is the 'Global Optimum'."
    },
    CBC: {
        title: "CBC (Coin-or Branch and Cut)",
        desc: "A high-performance Mixed Integer Programming solver. It explores the search space using branch-and-bound trees, pruning sub-optimal paths to ensure a 100% accurate result."
    },
    STOCHASTIC: {
        title: "Scenario-Based Stochastic Planning",
        desc: "Optimizes across multiple future scenarios (Base/High/Low) simultaneously, minimizing the EXPECTED cost rather than just a single forecast."
    },
    HEURISTIC: {
        title: "Greedy Flow-Balance Heuristic",
        desc: "In our real-time frontend simulation, a greedy algorithm prioritizes the lowest-cost paths while maintaining strict multi-period inventory carryover logic."
    }
};

export const OPTIMIZATION_STEPS = [
    {
        title: "Data Normalization",
        desc: "Ingesting raw clinker demand, capacity, and logistics costs into a standardized network graph.",
        icon: "📊"
    },
    {
        title: "Scenario Generation",
        desc: "Applying seasonal factors and ML confidence intervals to create valid demand distributions.",
        icon: "🎲"
    },
    {
        title: "Flow Balance Check",
        desc: "Ensuring Initial Stock + Production + Inflow = Demand + Outflow + Closing Stock for every node.",
        icon: "⚖️"
    },
    {
        title: "Iterative Sourcing",
        desc: "Solver iterates through IU-GU pairs to identify the global cost-minimum sourcing matrix.",
        icon: "🚀"
    },
    {
        title: "Constraint Validation",
        desc: "Final audit to ensure 100% Service Level and zero capacity violations.",
        icon: "🛡️"
    }
];
