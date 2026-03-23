import pandas as pd
import numpy as np

def audit_report():
    dfs = pd.read_excel('MassiveStressTest_Report.xlsx', sheet_name=None)
    input_dfs = pd.read_excel('MassiveStressTest_Clinker.xlsx', sheet_name=None)

    target_gu = 'GU_001'
    print(f'\n--- AUDIT FOR {target_gu} ---')

    open_stock = input_dfs['IUGUOpeningStock'].set_index('IUGU CODE')['OPENING STOCK'].to_dict()
    inv = open_stock.get(target_gu, 0)
    print(f'Starting Inventory at {target_gu}: {inv}')

    demand_map = input_dfs['ClinkerDemand'][input_dfs['ClinkerDemand']['IUGU CODE'] == target_gu].set_index('TIME PERIOD')['DEMAND'].to_dict()
    log_map = dfs['Logistics Plan'][dfs['Logistics Plan']['To'] == target_gu].groupby('Period')['Quantity'].sum().to_dict()
    res_inv_map = dfs['Inventory Plan'][dfs['Inventory Plan']['Location'] == target_gu].set_index('Period')['Closing Stock'].to_dict()

    current_inv = inv
    for t in range(1, 7):
        inflow = log_map.get(t, 0)
        demand = demand_map.get(t, 0)
        expected_closing = current_inv + inflow - demand
        actual_closing = res_inv_map.get(t, 0)
        diff = actual_closing - expected_closing
        print(f'Period {t}:')
        print(f'  Prev Inv: {current_inv:,.2f}')
        print(f'  + Inflow: {inflow:,.2f}')
        print(f'  - Demand: {demand:,.2f}')
        print(f'  = Expected Closing: {expected_closing:,.2f}')
        print(f'  Actual Closing: {actual_closing:,.2f}')
        print(f'  Discrepancy: {diff:,.6f}')
        current_inv = actual_closing

    print('\n--- REVENUE/COST RECONCILIATION ---')
    exec_df = dfs['Executive Summary'].set_index('Metric')['Value']
    actual_total_cost = exec_df['Total Operational Cost']
    prod_cost = exec_df['Total Production Cost']
    log_cost = exec_df['Total Logistics Cost']
    recon_cost = prod_cost + log_cost
    print(f'Total Prod Cost: {prod_cost:,.2f}')
    print(f'Total Log Cost: {log_cost:,.2f}')
    print(f'Summed Recon: {recon_cost:,.2f}')
    print(f'Exec Summary Total: {actual_total_cost:,.2f}')
    print(f'Cost Reconciliation Diff: {actual_total_cost - recon_cost:,.2f}')

    print('\n--- BASELINE MATH CHECK ---')
    # Baseline unit cost = avg prod cost + avg log cost
    avg_prod_cost = input_dfs['ProductionCost']['PRODUCTION COST'].mean()
    # Logistics is tricky as it's IU-GU pairs, but let's check the mean of freight + handling
    avg_log_cost = (input_dfs['LogisticsIUGU']['FREIGHT COST'] + input_dfs['LogisticsIUGU']['HANDLING COST']).mean()
    baseline_unit = avg_prod_cost + avg_log_cost
    total_delivered = exec_df['Total Delivered (Tons)']
    expected_baseline_total = total_delivered * baseline_unit
    actual_baseline = exec_df['Baseline Cost (Avg)']
    print(f'Avg Prod Unit: {avg_prod_cost:,.20f}')
    print(f'Avg Log Unit: {avg_log_cost:,.20f}')
    print(f'Baseline Unit: {baseline_unit:,.20f}')
    print(f'Total Delivered: {total_delivered:,.20f}')
    print(f'Expected Baseline: {expected_baseline_total:,.20f}')
    print(f'Actual Baseline in Report: {actual_baseline:,.20f}')
    print(f'Baseline Diff: {actual_baseline - expected_baseline_total:,.6f}')

if __name__ == "__main__":
    audit_report()
