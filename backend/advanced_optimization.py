import pandas as pd
import pulp as lp
import os

def optimize_patched_rational_plan():
    print("--- Starting Patched Rational Optimization (Ghost Node Fix) ---")

    # 1. Load Data
    file_path = r"Dataset_Dummy_Clinker_3MPlan.xlsx"
    if not os.path.exists(file_path):
        print("❌ Error: File not found.")
        return

    try:
        xls = pd.ExcelFile(file_path)
        def get_df(name): return pd.read_excel(xls, sheet_name=name) if name in xls.sheet_names else pd.DataFrame()

        df_dem = get_df('ClinkerDemand')
        df_cap = get_df('ClinkerCapacity')
        df_log = get_df('LogisticsIUGU')
        df_prod_cost = get_df('ProductionCost')
        df_stock = get_df('IUGUOpeningStock')
        df_hub = get_df('HubOpeningStock') 
        
    except Exception as e:
        print(f"Data Error: {e}")
        return

    # 2. Sets & Parameters
    periods = sorted(df_dem['TIME PERIOD'].unique())
    
    # --- 🛑 THE FIX: INCLUDE ALL LOGISTICS NODES ---
    # Previous code missed Hubs that were only in the logistics sheet.
    all_nodes = set(df_dem['IUGU CODE']) \
                .union(set(df_cap['IU CODE'])) \
                .union(set(df_log['FROM IU CODE'])) \
                .union(set(df_log['TO IUGU CODE']))
    
    print(f"Total Network Nodes Identified: {len(all_nodes)}")

    # Lookup Dictionaries
    demand = df_dem.set_index(['IUGU CODE', 'TIME PERIOD'])['DEMAND'].to_dict()
    capacity = df_cap.set_index(['IU CODE', 'TIME PERIOD'])['CAPACITY'].to_dict()
    prod_costs = df_prod_cost.set_index(['IU CODE', 'TIME PERIOD'])['PRODUCTION COST'].to_dict()
    
    # Stock
    opening_stock = df_stock.set_index('IUGU CODE')['OPENING STOCK'].to_dict()
    if not df_hub.empty:
        for _, r in df_hub.iterrows():
            # Ensure we catch different naming conventions if any
            opening_stock[r['IUGU']] = opening_stock.get(r['IUGU'], 0) + r['Opening Stock']

    # Logistics
    routes = {}
    for _, row in df_log.iterrows():
        key = (row['FROM IU CODE'], row['TO IUGU CODE'], row['TRANSPORT CODE'], row['TIME PERIOD'])
        routes[key] = row['FREIGHT COST'] + row['HANDLING COST']

    # Parameters
    REVENUE_PER_TON = 6000     
    SAFETY_STOCK_PCT = 0.10    # 10% Safety Buffer

    # 3. Model
    model = lp.LpProblem("Adani_Patched_Model", lp.LpMaximize)

    # Variables
    P = lp.LpVariable.dicts("Prod", capacity.keys(), lowBound=0, cat='Continuous')
    X = lp.LpVariable.dicts("Flow", routes.keys(), lowBound=0, cat='Continuous')
    I = lp.LpVariable.dicts("Stock", [(n,t) for n in all_nodes for t in periods], lowBound=0, cat='Continuous')
    S = lp.LpVariable.dicts("Sales", demand.keys(), lowBound=0, cat='Continuous')

    # Objective
    total_revenue = lp.lpSum([S[k] * REVENUE_PER_TON for k in S])
    total_prod_cost = lp.lpSum([P[k] * prod_costs.get(k, 2500) for k in P])
    total_log_cost  = lp.lpSum([X[k] * routes[k] for k in X])
    
    model += total_revenue - total_prod_cost - total_log_cost

    # 4. Constraints

    # Capacity
    for k, cap in capacity.items():
        model += P[k] <= cap

    # Sales Limit
    for k, dem in demand.items():
        model += S[k] <= dem

    # Mass Balance (Applied to ALL nodes now)
    for n in all_nodes:
        for t in periods:
            prev = opening_stock.get(n, 0) if t == 1 else I[n, t-1]
            prod = P.get((n, t), 0)
            inflow = lp.lpSum([X[r] for r in routes if r[1] == n and r[3] == t])
            outflow = lp.lpSum([X[r] for r in routes if r[0] == n and r[3] == t])
            sales = S.get((n, t), 0)
            
            # Constraint: Input must equal Output
            model += prev + prod + inflow - outflow - sales == I[n, t]

    # Safety Stock (Applied to Production Units)
    for (iu, t) in capacity.keys():
        if (iu, t) in I:
            min_stock = capacity[(iu, t)] * SAFETY_STOCK_PCT
            model += I[iu, t] >= min_stock

    # 5. Solve
    print("Solving Patched Model...")
    solver = lp.PULP_CBC_CMD(msg=False)
    model.solve(solver)

    # 6. Results & Audit
    status = lp.LpStatus[model.status]
    print(f"Status: {status}")

    if status == "Optimal":
        val_sales = sum(v.varValue for v in S.values())
        val_prod = sum(v.varValue for v in P.values())
        val_stock_start = sum(opening_stock.values())
        val_stock_end = sum(I[k].varValue for k in I if k[1] == max(periods))
        
        real_cost = lp.value(total_prod_cost) + lp.value(total_log_cost)

        print("\n=== 🕵️‍♂️ FINAL AUDIT (Patched) ===")
        total_inputs = val_prod + val_stock_start
        total_outputs = val_sales + val_stock_end
        
        print(f"Total Inputs:  {total_inputs:,.0f}")
        print(f"Total Outputs: {total_outputs:,.0f}")
        diff = abs(total_inputs - total_outputs)
        
        if diff < 1.0:
            print("✅ PHYSICS CHECK PASSED. (0.00 tons discrepancy)")
        else:
            print(f"❌ FAIL: {diff:,.2f} tons still missing. (Check Data)")

        print("\n=== 📉 TRUE PERFORMANCE ===")
        print(f"Total Demand:      {sum(demand.values()):,.0f}")
        print(f"Total Delivered:   {val_sales:,.0f}")
        print(f"Real Service Level: {(val_sales/sum(demand.values())*100):.2f}%")
        print(f"Safety Stock Held: {val_stock_end:,.0f} Tons")
        print(f"Avg Cost/Ton:      ₹ {real_cost/val_sales:,.2f}")
        
        # Save
        log_data = []
        for r in routes:
            if X[r].varValue > 0:
                log_data.append({"From": r[0], "To": r[1], "Qty": X[r].varValue, "Cost": X[r].varValue * routes[r]})
        pd.DataFrame(log_data).to_csv("Final_Rational_Plan.csv", index=False)
        print("Saved: Final_Rational_Plan.csv")

    else:
        print("Infeasible.")

if __name__ == "__main__":
    optimize_patched_rational_plan()