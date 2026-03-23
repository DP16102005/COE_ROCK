import pandas as pd
import pulp
import os
import sys

# Add current dir to path
sys.path.append(os.getcwd())

# Import original logic but override the file path
from backend.optimized_supply_chain import run_optimization

# We can hack the global constant in the module
import backend.optimized_supply_chain as osc
osc.EXCEL_FILE = "StressTest_Clinker.xlsx"
osc.REPORT_FILE = "StressTest_Report.xlsx"

if __name__ == "__main__":
    try:
        print("Starting solver on StressTest_Clinker.xlsx...")
        osc.run_optimization()
        print("Optimization complete. Report saved to StressTest_Report.xlsx.")
    except Exception as e:
        print(f"Solver failed: {e}")
