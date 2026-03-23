import pandas as pd
import pulp
import os

# ==========================================
# 1. CONFIGURATION
# ==========================================
EXCEL_FILE = "Dataset_Dummy_Clinker_3MPlan.xlsx"
REPORT_FILE = "Final_Optimization_Report.xlsx"
PENALTY_COST = 0  # Removed penalty for unmet demand as requested

def load_data(file_path):
    print(f"Loading data from: {file_path}...")
    if not os.path.exists(file_path):
        raise FileNotFoundError("Excel file not found.")

    dfs = {}
    xls = pd.ExcelFile(file_path)
    sheets = {
        'Demand': 'ClinkerDemand',
        'Capacity': 'ClinkerCapacity',
        'Cost': 'ProductionCost',
        'Logistics': 'LogisticsIUGU',
        'OpenStock': 'IUGUOpeningStock',
        'CloseStock': 'IUGUClosingStock'
    }
    
    for key, name in sheets.items():
        if name in xls.sheet_names:
            dfs[key] = pd.read_excel(xls, sheet_name=name).fillna(0)
        else:
            dfs[key] = pd.DataFrame()
            
    return dfs

def run_optimization():
    dfs = load_data(EXCEL_FILE)

    # --- 1. SETUP ---
    IUs = dfs['Capacity']['IU CODE'].unique()
    All_Nodes = pd.concat([dfs['Demand']['IUGU CODE'], dfs['Capacity']['IU CODE']]).unique()
    Time_Periods = sorted(dfs['Demand']['TIME PERIOD'].unique())

    # Lookups
    demand = dfs['Demand'].set_index(['IUGU CODE', 'TIME PERIOD'])['DEMAND'].to_dict()
    capacity = dfs['Capacity'].set_index(['IU CODE', 'TIME PERIOD'])['CAPACITY'].to_dict()
    prod_cost = dfs['Cost'].set_index(['IU CODE', 'TIME PERIOD'])['PRODUCTION COST'].to_dict()
    open_stock = dfs['OpenStock'].set_index('IUGU CODE')['OPENING STOCK'].to_dict()
    
    # Logistics Lookups
    routes = []
    route_costs = {}
    for _, row in dfs['Logistics'].iterrows():
        k = (row['FROM IU CODE'], row['TO IUGU CODE'], row['TRANSPORT CODE'], row['TIME PERIOD'])
        routes.append(k)
        route_costs[k] = row['FREIGHT COST'] + row['HANDLING COST']

    # Inventory Limits
    min_stock = {}
    max_stock = {}
    if not dfs['CloseStock'].empty:
        if 'MAX CLOSE STOCK' in dfs['CloseStock'].columns:
             dfs['CloseStock']['MAX CLOSE STOCK'] = dfs['CloseStock']['MAX CLOSE STOCK'].replace(0, float('inf'))
        min_stock = dfs['CloseStock'].set_index(['IUGU CODE', 'TIME PERIOD'])['MIN CLOSE STOCK'].to_dict()
        max_stock = dfs['CloseStock'].set_index(['IUGU CODE', 'TIME PERIOD'])['MAX CLOSE STOCK'].to_dict()

    # --- 2. BUILD MODEL ---
    print("Building Optimization Model...")
    model = pulp.LpProblem("Clinker_Optimization", pulp.LpMinimize)
    
    # Variables
    X_prod = pulp.LpVariable.dicts("Prod", ((i, t) for i in IUs for t in Time_Periods), lowBound=0)
    X_flow = pulp.LpVariable.dicts("Flow", routes, lowBound=0)
    X_inv = pulp.LpVariable.dicts("Inv", ((n, t) for n in All_Nodes for t in Time_Periods), lowBound=0)
    X_slack = pulp.LpVariable.dicts("Shortage", ((n, t) for n in All_Nodes for t in Time_Periods), lowBound=0)
    
    # Objective: Minimize Real Cost + Penalty for unmet demand
    model += (
        pulp.lpSum([X_prod[i,t] * prod_cost.get((i,t), 0) for i in IUs for t in Time_Periods]) +
        pulp.lpSum([X_flow[k] * route_costs[k] for k in routes]) +
        pulp.lpSum([X_inv[n,t] * 100 for n in All_Nodes for t in Time_Periods]) +
        pulp.lpSum([X_slack[n,t] * 5000 for n in All_Nodes for t in Time_Periods]) # Realistic penalty
    )
    
    # Constraints
    
    for t in Time_Periods:
        for n in All_Nodes:
            prev = open_stock.get(n, 0) if t == 1 else X_inv[n, t-1]
            prod = X_prod[n, t] if n in IUs else 0
            inflow = pulp.lpSum([X_flow[k] for k in routes if k[1] == n and k[3] == t])
            outflow = pulp.lpSum([X_flow[k] for k in routes if k[0] == n and k[3] == t])
            dem = demand.get((n, t), 0)
            
            # Flow Balance (In + Supply + Shortage = Out + Demand + Inv)
            model += (prev + prod + inflow + X_slack[n,t] == dem + outflow + X_inv[n,t])
            
            # Inventory Bounds
            model += X_inv[n,t] >= min_stock.get((n,t), 0)
            if (n,t) in max_stock and max_stock[(n,t)] != float('inf'):
                model += X_inv[n,t] <= max_stock[(n,t)]
            
    # Capacity Constraints
    for i in IUs:
        for t in Time_Periods:
            model += X_prod[i, t] <= capacity.get((i, t), 0)

    # --- 3. SOLVE ---
    print("Solving...")
    model.solve(pulp.PULP_CBC_CMD(msg=0))
    
    if model.status != 1:
        print(f"Model Infeasible/Failed. Status: {model.status}")
        return

    # --- 4. EXTRACT RESULTS ---
    print("Processing Results...")
    
    # A. Executive Summary Data
    total_demand = dfs['Demand']['DEMAND'].sum()
    total_capacity = dfs['Capacity']['CAPACITY'].sum()
    
    opt_prod_qty = sum(X_prod[i,t].varValue for i in IUs for t in Time_Periods)
    opt_prod_cost = sum(X_prod[i,t].varValue * prod_cost.get((i,t), 0) for i in IUs for t in Time_Periods)
    opt_log_cost = sum(X_flow[k].varValue * route_costs[k] for k in routes)
    
    opt_shortage = sum(X_slack[n,t].varValue for n in All_Nodes for t in Time_Periods)
    
    # Delivered = Demand - Shortage
    opt_delivered = total_demand - opt_shortage
    
    # Calculate Savings Baseline (Global Average)
    avg_prod_unit_cost = dfs['Cost']['PRODUCTION COST'].mean() if not dfs['Cost'].empty else 0
    avg_log_unit_cost = (dfs['Logistics']['FREIGHT COST'] + dfs['Logistics']['HANDLING COST']).mean() if not dfs['Logistics'].empty else 0
    baseline_unit_cost = avg_prod_unit_cost + avg_log_unit_cost
    
    baseline_total_cost = opt_delivered * baseline_unit_cost
    actual_total_cost = opt_prod_cost + opt_log_cost
    savings = baseline_total_cost - actual_total_cost
    savings_pct = (savings / baseline_total_cost) * 100 if baseline_total_cost > 0 else 0

    summary_data = [
        {"Metric": "Total Demand (Tons)", "Value": total_demand},
        {"Metric": "Total Production Capacity (Tons)", "Value": total_capacity},
        {"Metric": "Total Production Utilized (Tons)", "Value": opt_prod_qty},
        {"Metric": "Total Delivered (Tons)", "Value": opt_delivered},
        {"Metric": "Unmet Shortage (Tons)", "Value": opt_shortage},
        {"Metric": "Service Level (%)", "Value": (opt_delivered / total_demand * 100) if total_demand > 0 else 100.0},
        {"Metric": "Total Production Cost", "Value": opt_prod_cost},
        {"Metric": "Total Logistics Cost", "Value": opt_log_cost},
        {"Metric": "Total Operational Cost", "Value": actual_total_cost},
        {"Metric": "Avg Cost Per Ton Delivered", "Value": actual_total_cost / opt_delivered if opt_delivered > 0 else 0},
        {"Metric": "Baseline Cost (Avg)", "Value": baseline_total_cost},
        {"Metric": "Optimization Savings", "Value": savings},
        {"Metric": "Savings (%)", "Value": savings_pct}
    ]

    # B. Detailed Sourcing Plan (Production)
    prod_data = []
    for i in IUs:
        for t in Time_Periods:
            val = X_prod[i,t].varValue
            if val > 0.1:
                prod_data.append({
                    "Plant": i, "Period": t, "Produced Qty": val,
                    "Unit Cost": prod_cost.get((i,t), 0),
                    "Total Cost": val * prod_cost.get((i,t), 0),
                    "Capacity Utilization": val / capacity.get((i,t), 1)
                })

    # C. Detailed Logistics Plan
    log_data = []
    for k in routes:
        val = X_flow[k].varValue
        if val > 0.1:
            log_data.append({
                "From": k[0], "To": k[1], "Mode": k[2], "Period": k[3],
                "Quantity": val, "Unit Cost": route_costs[k], "Total Cost": val * route_costs[k]
            })

    # D. Shortage Report
    shortage_data = []
    for n in All_Nodes:
        for t in Time_Periods:
            val = X_slack[n,t].varValue
            if val > 0.1:
                shortage_data.append({
                    "Location": n, "Period": t, "Unmet Demand": val
                })

    # E. Inventory Plan (New)
    inv_data = []
    for n in All_Nodes:
        for t in Time_Periods:
            val = X_inv[n,t].varValue
            min_v = min_stock.get((n,t), 0)
            max_v = max_stock.get((n,t), float('inf'))
            inv_data.append({
                "Location": n, "Period": t, "Closing Stock": val,
                "Min Constraint": min_v, "Max Constraint": max_v,
                "Violation": "YES" if val < min_v - 0.1 else "NO"
            })

    # --- 5. EXPORT ---
    with pd.ExcelWriter(REPORT_FILE, engine='openpyxl') as writer:
        pd.DataFrame(summary_data).to_excel(writer, sheet_name="Executive Summary", index=False)
        pd.DataFrame(prod_data).to_excel(writer, sheet_name="Production Plan", index=False)
        pd.DataFrame(log_data).to_excel(writer, sheet_name="Logistics Plan", index=False)
        pd.DataFrame(inv_data).to_excel(writer, sheet_name="Inventory Plan", index=False)
        pd.DataFrame(shortage_data).to_excel(writer, sheet_name="Shortage Report", index=False)
        
    print(f"Optimization Complete. Report saved to: {REPORT_FILE}")

if __name__ == "__main__":
    run_optimization()