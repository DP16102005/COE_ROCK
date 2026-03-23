import pandas as pd
import numpy as np
import random

def create_massive_stress_test():
    # 10 IUs, 50 GUs, 6 Periods
    ius = [f'IU_{i:03d}' for i in range(1, 11)]
    gus = [f'GU_{i:03d}' for i in range(1, 51)]
    periods = list(range(1, 7))
    
    # 1. Demand: Random but large
    demand_rows = []
    for g in gus:
        for t in periods:
            demand_rows.append({'IUGU CODE': g, 'TIME PERIOD': t, 'DEMAND': random.randint(10000, 50000)})
    
    # 2. Capacity: Ensure total capacity > total demand to keep it feasible as a hard constraint
    # Total demand ≈ 50 * 6 * 30000 = 9M. 
    # Total Capacity ≈ 10 * 6 * 1M = 60M. (Safe)
    capacity_rows = []
    for i in ius:
        for t in periods:
            capacity_rows.append({'IU CODE': i, 'TIME PERIOD': t, 'CAPACITY': random.randint(800000, 1500000)})
            
    # 3. Production Costs: Random spread
    cost_rows = []
    for i in ius:
        for t in periods:
            cost_rows.append({'IU CODE': i, 'TIME PERIOD': t, 'PRODUCTION COST': random.randint(1500, 3000)})
            
    # 4. Logistics: Sparse but sufficient connectivity
    log_rows = []
    for i in ius:
        # Each IU connects to a random 60% of GUs
        targets = random.sample(gus, int(len(gus) * 0.6))
        for g in targets:
            for t in periods:
                mode = 'RAIL' if random.random() > 0.4 else 'ROAD'
                dist = random.randint(300, 2500)
                cost = dist * (0.7 if mode == 'RAIL' else 1.2)
                log_rows.append({
                    'FROM IU CODE': i, 'TO IUGU CODE': g, 'TIME PERIOD': t,
                    'TRANSPORT CODE': mode, 'FREIGHT COST': round(cost, 2), 'HANDLING COST': 50
                })
                
    # 5. Inventory
    open_rows = [{'IUGU CODE': node, 'OPENING STOCK': random.randint(5000, 20000)} for node in (ius + gus)]
    
    close_rows = []
    for node in (ius + gus):
        for t in periods:
            close_rows.append({
                'IUGU CODE': node, 'TIME PERIOD': t, 
                'MIN CLOSE STOCK': 2000, 'MAX CLOSE STOCK': 500000
            })

    # Save
    with pd.ExcelWriter('MassiveStressTest_Clinker.xlsx') as writer:
        pd.DataFrame(demand_rows).to_excel(writer, sheet_name='ClinkerDemand', index=False)
        pd.DataFrame(capacity_rows).to_excel(writer, sheet_name='ClinkerCapacity', index=False)
        pd.DataFrame(cost_rows).to_excel(writer, sheet_name='ProductionCost', index=False)
        pd.DataFrame(log_rows).to_excel(writer, sheet_name='LogisticsIUGU', index=False)
        pd.DataFrame(open_rows).to_excel(writer, sheet_name='IUGUOpeningStock', index=False)
        pd.DataFrame(close_rows).to_excel(writer, sheet_name='IUGUClosingStock', index=False)

    print("MassiveStressTest_Clinker.xlsx created with 10 IUs, 50 GUs, and 6 Periods.")

if __name__ == "__main__":
    create_massive_stress_test()
