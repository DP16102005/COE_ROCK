import pandas as pd

def show_comparison():
    df = pd.read_excel('MassiveStressTest_Report.xlsx', sheet_name='Executive Summary')
    print('--- OPTIMIZATION PERFORMANCE RESULTS ---')
    for i, row in df.iterrows():
        print(f"{row['Metric']}: {row['Value']}")

if __name__ == "__main__":
    show_comparison()
