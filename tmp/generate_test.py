import pandas as pd
import numpy as np

def create_stress_test_data():
    # 2 IUs, 2 GUs, 2 Periods
    # IU_CHEAP: Low cost, distant.
    # IU_EXPENSIVE: High cost, close.
    
    periods = [1, 2]
    ius = ['IU_CHEAP', 'IU_EXPENSIVE']
    gus = ['GU_DISTANT', 'GU_CLOSE']
    
    # Demand: High in Period 1, Low in Period 2
    demand_data = [
        {'IUGU CODE': 'GU_DISTANT', 'TIME PERIOD': 1, 'DEMAND': 100000},
        {'IUGU CODE': 'GU_DISTANT', 'TIME PERIOD': 2, 'DEMAND': 50000},
        {'IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 1, 'DEMAND': 100000},
        {'IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 2, 'DEMAND': 50000},
    ]
    
    # Capacity: IU_CHEAP has 80k (not enough for 200k demand), IU_EXPENSIVE has enough.
    capacity_data = [
        {'IU CODE': 'IU_CHEAP', 'TIME PERIOD': 1, 'CAPACITY': 80000},
        {'IU CODE': 'IU_CHEAP', 'TIME PERIOD': 2, 'CAPACITY': 80000},
        {'IU CODE': 'IU_EXPENSIVE', 'TIME PERIOD': 1, 'CAPACITY': 500000},
        {'IU CODE': 'IU_EXPENSIVE', 'TIME PERIOD': 2, 'CAPACITY': 500000},
    ]
    
    # Costs: IU_CHEAP (1000) vs IU_EXPENSIVE (5000)
    cost_data = [
        {'IU CODE': 'IU_CHEAP', 'TIME PERIOD': 1, 'PRODUCTION COST': 1000},
        {'IU CODE': 'IU_CHEAP', 'TIME PERIOD': 2, 'PRODUCTION COST': 1000},
        {'IU CODE': 'IU_EXPENSIVE', 'TIME PERIOD': 1, 'PRODUCTION COST': 5000},
        {'IU CODE': 'IU_EXPENSIVE', 'TIME PERIOD': 2, 'PRODUCTION COST': 5000},
    ]
    
    # Logistics: Road is expensive, Rail is cheap.
    # IU_CHEAP -> GU_DISTANT: Rail (10), Road (100)
    # IU_EXPENSIVE -> GU_CLOSE: Road (50)
    logistics_data = [
        {'FROM IU CODE': 'IU_CHEAP', 'TO IUGU CODE': 'GU_DISTANT', 'TIME PERIOD': 1, 'TRANSPORT CODE': 'RAIL', 'FREIGHT COST': 10, 'HANDLING COST': 0},
        {'FROM IU CODE': 'IU_CHEAP', 'TO IUGU CODE': 'GU_DISTANT', 'TIME PERIOD': 2, 'TRANSPORT CODE': 'RAIL', 'FREIGHT COST': 10, 'HANDLING COST': 0},
        {'FROM IU CODE': 'IU_EXPENSIVE', 'TO IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 1, 'TRANSPORT CODE': 'ROAD', 'FREIGHT COST': 50, 'HANDLING COST': 0},
        {'FROM IU CODE': 'IU_EXPENSIVE', 'TO IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 2, 'TRANSPORT CODE': 'ROAD', 'FREIGHT COST': 50, 'HANDLING COST': 0},
        # Add a more expensive route from CHEAP to prove it still uses it till capacity
        {'FROM IU CODE': 'IU_CHEAP', 'TO IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 1, 'TRANSPORT CODE': 'ROAD', 'FREIGHT COST': 500, 'HANDLING COST': 0},
    ]
    
    # Stock
    open_stock = [
        {'IUGU CODE': 'GU_DISTANT', 'OPENING STOCK': 0}, 
        {'IUGU CODE': 'GU_CLOSE', 'OPENING STOCK': 0},
        {'IUGU CODE': 'IU_CHEAP', 'OPENING STOCK': 0},
        {'IUGU CODE': 'IU_EXPENSIVE', 'OPENING STOCK': 0}
    ]
    # Closing stock constraints
    close_stock = [
        {'IUGU CODE': 'GU_DISTANT', 'TIME PERIOD': 1, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
        {'IUGU CODE': 'GU_DISTANT', 'TIME PERIOD': 2, 'MIN CLOSE STOCK': 1000, 'MAX CLOSE STOCK': 1000000}, # Force some stock in P2
        {'IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 1, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
        {'IUGU CODE': 'GU_CLOSE', 'TIME PERIOD': 2, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
        {'IUGU CODE': 'IU_CHEAP', 'TIME PERIOD': 1, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
        {'IUGU CODE': 'IU_CHEAP', 'TIME PERIOD': 2, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
        {'IUGU CODE': 'IU_EXPENSIVE', 'TIME PERIOD': 1, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
        {'IUGU CODE': 'IU_EXPENSIVE', 'TIME PERIOD': 2, 'MIN CLOSE STOCK': 0, 'MAX CLOSE STOCK': 1000000},
    ]
    
    with pd.ExcelWriter('StressTest_Clinker.xlsx') as writer:
        pd.DataFrame(demand_data).to_excel(writer, sheet_name='ClinkerDemand', index=False)
        pd.DataFrame(capacity_data).to_excel(writer, sheet_name='ClinkerCapacity', index=False)
        pd.DataFrame(cost_data).to_excel(writer, sheet_name='ProductionCost', index=False)
        pd.DataFrame(logistics_data).to_excel(writer, sheet_name='LogisticsIUGU', index=False)
        pd.DataFrame(open_stock).to_excel(writer, sheet_name='IUGUOpeningStock', index=False)
        pd.DataFrame(close_stock).to_excel(writer, sheet_name='IUGUClosingStock', index=False)

    print("StressTest_Clinker.xlsx created.")

if __name__ == "__main__":
    create_stress_test_data()
