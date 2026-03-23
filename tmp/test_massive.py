import pandas as pd
import pulp
import os
import sys

# Add current dir to path
sys.path.append(os.getcwd())

# Import original logic
import backend.optimized_supply_chain as osc
osc.EXCEL_FILE = "MassiveStressTest_Clinker.xlsx"
osc.REPORT_FILE = "MassiveStressTest_Report.xlsx"

if __name__ == "__main__":
    try:
        print("Starting solver on MassiveStressTest_Clinker.xlsx...")
        osc.run_optimization()
        print("Optimization complete. Report saved to MassiveStressTest_Report.xlsx.")
        
        # Verify 100% Service Level
        df = pd.read_excel("MassiveStressTest_Report.xlsx", sheet_name="Executive Summary")
        service_level = df[df['Metric'] == 'Service Level (%)']['Value'].values[0]
        print(f"VERIFICATION RESULT: Service Level = {service_level}%")
        
        if service_level >= 99.99:
            print("SUCCESS: Demand satisfied with hard constraints.")
        else:
            print("FAILURE: Demand not satisfied despite hard constraints.")
            
    except Exception as e:
        print(f"Solver failed: {e}")
