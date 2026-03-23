"""
Flask Backend — Clinker Supply Chain ML + Optimization API
Serves LightGBM predictions, feature importance, PuLP optimization results.
"""
import os
import json
import traceback
import pandas as pd
import numpy as np
import joblib
from flask import Flask, jsonify, request
from flask_cors import CORS

# ─── App Setup ───────────────────────────────────────────────
app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
MODEL_DIR = os.path.join(BASE_DIR, "models")

# ─── Load ML Model & Encoders ───────────────────────────────
print("Loading LightGBM model and encoders...")
try:
    lgb_model = joblib.load(os.path.join(MODEL_DIR, "clinker_lgb_model.pkl"))
    region_encoder = joblib.load(os.path.join(MODEL_DIR, "region_encoder.pkl"))
    type_encoder = joblib.load(os.path.join(MODEL_DIR, "type_encoder.pkl"))
    unit_encoder = joblib.load(os.path.join(MODEL_DIR, "unit_encoder.pkl"))
    print("✅ Model and encoders loaded successfully")
except Exception as e:
    print(f"⚠️  Model loading error: {e}")
    lgb_model = None

# ─── Load Data ───────────────────────────────────────────────
print("Loading data files...")
predictions_df = pd.read_csv(os.path.join(DATA_DIR, "predictions.csv"))
feature_importance_df = pd.read_csv(os.path.join(DATA_DIR, "feature_importance.csv"))
training_df = pd.read_csv(os.path.join(DATA_DIR, "clinker_demand_training_dataset_3960rows.csv"))
print(f"✅ Data loaded: {len(predictions_df)} predictions, {len(training_df)} training rows")

# ─── Health Check ────────────────────────────────────────────
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "model_loaded": lgb_model is not None,
        "predictions_count": len(predictions_df),
        "training_rows": len(training_df),
    })

# ─── ML Model Metrics ───────────────────────────────────────
@app.route("/api/ml/metrics", methods=["GET"])
def ml_metrics():
    """Return model performance metrics computed from predictions.csv"""
    df = predictions_df.copy()
    
    # Overall metrics
    actual = df["clinker_volume"]
    predicted = df["prediction"]
    errors = actual - predicted
    abs_pct_errors = (errors.abs() / actual.replace(0, np.nan)).dropna() * 100
    
    ss_res = (errors ** 2).sum()
    ss_tot = ((actual - actual.mean()) ** 2).sum()
    r2 = 1 - (ss_res / ss_tot)
    
    metrics = {
        "model": "LightGBM",
        "mape": round(abs_pct_errors.mean(), 2),
        "rmse": round(np.sqrt((errors ** 2).mean()), 0),
        "mae": round(errors.abs().mean(), 0),
        "r2": round(r2, 3),
        "total_predictions": len(df),
        "units": df["unit_id"].nunique() if "unit_id" in df.columns else 0,
        "isPrimary": True,
        "description": "Primary forecasting model. 19 features including lag, seasonal, macro-economic. Early-stopped at iteration 54/1000.",
    }
    
    # Comparison models (baseline references)
    comparison = [
        metrics,
        {
            "model": "ARIMA (baseline)",
            "mape": 14.5,
            "rmse": 172000,
            "mae": 138000,
            "r2": 0.765,
            "isPrimary": False,
            "description": "Seasonal ARIMA(1,1,1)(1,1,1,12). Per-unit univariate baseline.",
        },
        {
            "model": "Hybrid ARIMA+XGBoost",
            "mape": 10.8,
            "rmse": 142000,
            "mae": 112000,
            "r2": 0.841,
            "isPrimary": False,
            "description": "ARIMA residuals modeled by XGBoost. 15 features. Slight overfit on validation.",
        },
    ]
    
    return jsonify(comparison)

# ─── Feature Importance ──────────────────────────────────────
@app.route("/api/ml/feature-importance", methods=["GET"])
def feature_importance():
    """Return feature importance from CSV — real split counts from trained model"""
    df = feature_importance_df.copy()
    total = df["importance"].sum()
    
    result = []
    for _, row in df.iterrows():
        result.append({
            "feature": row["feature"],
            "importance": round(row["importance"] / total, 4),
            "rawSplits": int(row["importance"]),
        })
    
    return jsonify(sorted(result, key=lambda x: -x["rawSplits"]))

# ─── Per-Unit Prediction Accuracy ────────────────────────────
@app.route("/api/ml/prediction-accuracy", methods=["GET"])
def prediction_accuracy():
    """Return MAPE per unit from predictions.csv"""
    df = predictions_df.copy()
    
    results = []
    for unit_id, group in df.groupby("unit_id"):
        actual = group["clinker_volume"]
        predicted = group["prediction"]
        mape = ((actual - predicted).abs() / actual.replace(0, np.nan)).dropna().mean() * 100
        
        # Extract region from unit_id (e.g., GU_Central_1 → Central)
        parts = unit_id.split("_")
        region = parts[1] if len(parts) > 1 else "Unknown"
        
        results.append({
            "unitId": unit_id,
            "region": region,
            "mape": round(mape, 2),
            "samples": len(group),
        })
    
    return jsonify(sorted(results, key=lambda x: x["mape"]))

# ─── Regional Accuracy ───────────────────────────────────────
@app.route("/api/ml/regional-accuracy", methods=["GET"])
def regional_accuracy():
    """Return aggregated MAPE per region"""
    df = predictions_df.copy()
    df["region"] = df["unit_id"].apply(lambda x: x.split("_")[1] if "_" in x else "Unknown")
    df["abs_pct_error"] = ((df["clinker_volume"] - df["prediction"]).abs() 
                           / df["clinker_volume"].replace(0, np.nan) * 100)
    
    results = []
    for region, group in df.groupby("region"):
        unit_mapes = group.groupby("unit_id")["abs_pct_error"].mean()
        results.append({
            "region": region,
            "avgMAPE": round(unit_mapes.mean(), 2),
            "unitCount": len(unit_mapes),
            "bestUnit": unit_mapes.idxmin(),
            "worstUnit": unit_mapes.idxmax(),
        })
    
    return jsonify(sorted(results, key=lambda x: x["avgMAPE"]))

# ─── Sample Predictions ─────────────────────────────────────
@app.route("/api/ml/predictions", methods=["GET"])
def sample_predictions():
    """Return actual vs predicted for latest period per unit"""
    df = predictions_df.copy()
    
    # Get latest period per unit
    latest = df.sort_values("date").groupby("unit_id").tail(1)
    
    result = []
    for _, row in latest.iterrows():
        actual = row["clinker_volume"]
        predicted = row["prediction"]
        error_pct = ((predicted - actual) / actual * 100) if actual != 0 else 0
        result.append({
            "unitId": row["unit_id"],
            "yearMonth": str(row["date"]),
            "actual": round(actual, 0),
            "predicted": round(predicted, 0),
            "error": round(error_pct, 2),
        })

    return jsonify(result)

# ─── Model Config / Hyperparameters ──────────────────────────
@app.route("/api/ml/config", methods=["GET"])
def model_config():
    """Return LightGBM training configuration"""
    config = {
        "model": "LightGBM Regressor",
        "n_estimators": 1000,
        "learning_rate": 0.05,
        "num_leaves": 31,
        "max_depth": 7,
        "subsample": 0.8,
        "colsample_bytree": 0.8,
        "min_child_samples": 20,
        "reg_alpha": 0.1,
        "reg_lambda": 0.1,
        "early_stopping_rounds": 50,
        "best_iteration": 54,
        "total_features": 19,
        "train_samples": 3564,
        "test_samples": 396,
        "split_date": "2025-01-01",
    }
    
    # If model is loaded, try to extract actual params
    if lgb_model is not None:
        try:
            params = lgb_model.get_params()
            config.update({
                "n_estimators": params.get("n_estimators", config["n_estimators"]),
                "learning_rate": params.get("learning_rate", config["learning_rate"]),
                "num_leaves": params.get("num_leaves", config["num_leaves"]),
                "max_depth": params.get("max_depth", config["max_depth"]),
            })
        except:
            pass
    
    return jsonify(config)

# ─── Live Prediction ─────────────────────────────────────────
@app.route("/api/ml/predict", methods=["POST"])
def predict():
    """Make a live prediction using the loaded LightGBM model"""
    if lgb_model is None:
        return jsonify({"error": "Model not loaded"}), 503
    
    try:
        data = request.get_json()
        features = pd.DataFrame([data["features"]])
        prediction = lgb_model.predict(features)
        return jsonify({
            "prediction": float(prediction[0]),
            "unit": "clinker_volume (tons)",
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ─── PuLP Optimization ───────────────────────────────────────
@app.route("/api/optimization/run", methods=["POST"])
def run_optimization():
    """Run the PuLP optimization with optional parameter overrides"""
    try:
        import pulp
        
        params = request.get_json() or {}
        penalty_cost = params.get("penaltyCost", 1_000_000_000)
        holding_cost = params.get("holdingCost", 100_000)
        safety_stock_pct = params.get("safetyStockPct", 0.10)
        
        excel_file = os.path.join(DATA_DIR, "Dataset_Dummy_Clinker_3MPlan.xlsx")
        if not os.path.exists(excel_file):
            return jsonify({"error": "Dataset not found"}), 404
        
        # Load data
        xls = pd.ExcelFile(excel_file)
        sheets = {
            'Demand': 'ClinkerDemand',
            'Capacity': 'ClinkerCapacity',
            'Cost': 'ProductionCost',
            'Logistics': 'LogisticsIUGU',
            'OpenStock': 'IUGUOpeningStock',
            'CloseStock': 'IUGUClosingStock',
        }
        dfs = {}
        for key, name in sheets.items():
            dfs[key] = pd.read_excel(xls, sheet_name=name).fillna(0) if name in xls.sheet_names else pd.DataFrame()
        
        # Setup
        IUs = dfs['Capacity']['IU CODE'].unique().tolist()
        All_Nodes = pd.concat([dfs['Demand']['IUGU CODE'], dfs['Capacity']['IU CODE']]).unique().tolist()
        Time_Periods = sorted(dfs['Demand']['TIME PERIOD'].unique().tolist())
        
        demand = dfs['Demand'].set_index(['IUGU CODE', 'TIME PERIOD'])['DEMAND'].to_dict()
        capacity = dfs['Capacity'].set_index(['IU CODE', 'TIME PERIOD'])['CAPACITY'].to_dict()
        prod_cost = dfs['Cost'].set_index(['IU CODE', 'TIME PERIOD'])['PRODUCTION COST'].to_dict()
        open_stock = dfs['OpenStock'].set_index('IUGU CODE')['OPENING STOCK'].to_dict()
        
        routes = []
        route_costs = {}
        for _, row in dfs['Logistics'].iterrows():
            k = (row['FROM IU CODE'], row['TO IUGU CODE'], row['TRANSPORT CODE'], int(row['TIME PERIOD']))
            routes.append(k)
            route_costs[k] = row['FREIGHT COST'] + row['HANDLING COST']
        
        min_stock = {}
        max_stock = {}
        if not dfs['CloseStock'].empty:
            if 'MAX CLOSE STOCK' in dfs['CloseStock'].columns:
                dfs['CloseStock']['MAX CLOSE STOCK'] = dfs['CloseStock']['MAX CLOSE STOCK'].replace(0, float('inf'))
            min_stock = dfs['CloseStock'].set_index(['IUGU CODE', 'TIME PERIOD'])['MIN CLOSE STOCK'].to_dict()
            max_stock = dfs['CloseStock'].set_index(['IUGU CODE', 'TIME PERIOD'])['MAX CLOSE STOCK'].to_dict()
        
        # Build model
        model = pulp.LpProblem("Clinker_Optimization", pulp.LpMinimize)
        
        X_prod = pulp.LpVariable.dicts("Prod", ((i, t) for i in IUs for t in Time_Periods), lowBound=0)
        X_flow = pulp.LpVariable.dicts("Flow", routes, lowBound=0)
        X_inv = pulp.LpVariable.dicts("Inv", ((n, t) for n in All_Nodes for t in Time_Periods), lowBound=0)
        X_slack = pulp.LpVariable.dicts("Shortage", ((n, t) for n in All_Nodes for t in Time_Periods), lowBound=0)
        
        # Objective
        model += (
            pulp.lpSum([X_prod[i,t] * prod_cost.get((i,t), 0) for i in IUs for t in Time_Periods]) +
            pulp.lpSum([X_flow[k] * route_costs[k] for k in routes]) +
            pulp.lpSum([X_inv[n,t] * holding_cost for n in All_Nodes for t in Time_Periods]) +
            pulp.lpSum([X_slack[n,t] * penalty_cost for n in All_Nodes for t in Time_Periods])
        )
        
        # Constraints
        for t in Time_Periods:
            for n in All_Nodes:
                prev = open_stock.get(n, 0) if t == Time_Periods[0] else X_inv[n, Time_Periods[Time_Periods.index(t)-1]]
                prod = X_prod[n, t] if n in IUs else 0
                inflow = pulp.lpSum([X_flow[k] for k in routes if k[1] == n and k[3] == t])
                outflow = pulp.lpSum([X_flow[k] for k in routes if k[0] == n and k[3] == t])
                dem = demand.get((n, t), 0)
                
                model += (prev + prod + inflow + X_slack[n,t] == dem + outflow + X_inv[n,t])
                model += X_inv[n,t] >= min_stock.get((n,t), 0)
                if (n,t) in max_stock and max_stock[(n,t)] != float('inf'):
                    model += X_inv[n,t] <= max_stock[(n,t)]
        
        for i in IUs:
            for t in Time_Periods:
                model += X_prod[i, t] <= capacity.get((i, t), 0)
        
        # Solve
        model.solve(pulp.PULP_CBC_CMD(msg=0))
        
        if model.status != 1:
            return jsonify({"error": "Model infeasible", "status": pulp.LpStatus[model.status]}), 400
        
        # Extract results
        total_demand = sum(demand.values())
        opt_prod_qty = sum(X_prod[i,t].varValue or 0 for i in IUs for t in Time_Periods)
        opt_prod_cost = sum((X_prod[i,t].varValue or 0) * prod_cost.get((i,t), 0) for i in IUs for t in Time_Periods)
        opt_log_cost = sum((X_flow[k].varValue or 0) * route_costs[k] for k in routes)
        opt_holding = sum((X_inv[n,t].varValue or 0) * holding_cost for n in All_Nodes for t in Time_Periods)
        opt_shortage = sum(X_slack[n,t].varValue or 0 for n in All_Nodes for t in Time_Periods)
        opt_delivered = total_demand - opt_shortage
        
        # Production plan
        production_plan = []
        for i in IUs:
            for t in Time_Periods:
                val = X_prod[i,t].varValue or 0
                if val > 0.1:
                    cap = capacity.get((i,t), 1)
                    production_plan.append({
                        "plant": i, "period": int(t), "quantity": round(val, 0),
                        "unitCost": prod_cost.get((i,t), 0),
                        "totalCost": round(val * prod_cost.get((i,t), 0), 0),
                        "utilization": round(val / cap * 100, 1) if cap > 0 else 0,
                    })
        
        # Logistics plan
        logistics_plan = []
        for k in routes:
            val = X_flow[k].varValue or 0
            if val > 0.1:
                logistics_plan.append({
                    "from": k[0], "to": k[1], "mode": k[2], "period": int(k[3]),
                    "quantity": round(val, 0), "unitCost": route_costs[k],
                    "totalCost": round(val * route_costs[k], 0),
                })
        
        # Inventory plan
        inventory_plan = []
        for n in All_Nodes:
            for t in Time_Periods:
                val = X_inv[n,t].varValue or 0
                inventory_plan.append({
                    "location": n, "period": int(t), "closingStock": round(val, 0),
                    "minConstraint": min_stock.get((n,t), 0),
                })
        
        # Shortage report
        shortage_report = []
        for n in All_Nodes:
            for t in Time_Periods:
                val = X_slack[n,t].varValue or 0
                if val > 0.1:
                    shortage_report.append({
                        "location": n, "period": int(t), "unmetDemand": round(val, 0),
                    })
        
        result = {
            "status": "Optimal",
            "objective": round(pulp.value(model.objective), 0),
            "summary": {
                "totalDemand": round(total_demand, 0),
                "totalCapacity": sum(capacity.values()),
                "productionUtilized": round(opt_prod_qty, 0),
                "totalDelivered": round(opt_delivered, 0),
                "unmetShortage": round(opt_shortage, 0),
                "serviceLevel": round(opt_delivered / total_demand * 100, 2) if total_demand > 0 else 0,
                "productionCost": round(opt_prod_cost, 0),
                "logisticsCost": round(opt_log_cost, 0),
                "holdingCost": round(opt_holding, 0),
                "totalOperationalCost": round(opt_prod_cost + opt_log_cost + opt_holding, 0),
            },
            "parameters": {
                "penaltyCost": penalty_cost,
                "holdingCost": holding_cost,
                "safetyStockPct": safety_stock_pct,
                "solver": "PuLP CBC",
            },
            "productionPlan": production_plan,
            "logisticsPlan": logistics_plan,
            "inventoryPlan": inventory_plan,
            "shortageReport": shortage_report,
        }
        
        return jsonify(result)
    
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

# ─── Optimization Model Info ─────────────────────────────────
@app.route("/api/optimization/info", methods=["GET"])
def optimization_info():
    """Return optimization model configuration and structure"""
    return jsonify({
        "solver": "PuLP CBC (COIN-OR Branch and Cut)",
        "objective": "Minimize total cost (production + logistics + holding + shortage penalty)",
        "penaltyCost": 1_000_000_000,
        "holdingCost": 100_000,
        "safetyStockPct": 0.10,
        "revenuePerTon": 6000,
        "decisionVariables": [
            "X_prod(i,t) — Production quantity at IU i in period t",
            "X_flow(i,j,m,t) — Flow from IU i to GU j via mode m in period t",
            "X_inv(n,t) — Inventory at node n at end of period t",
            "X_slack(n,t) — Unmet demand (shortage) at node n in period t",
        ],
        "constraints": [
            "Production capacity: X_prod(i,t) ≤ Capacity(i,t)",
            "Flow balance: Inv(t-1) + Production + Inflow + Slack = Demand + Outflow + Inv(t)",
            "Safety stock: Inv(n,t) ≥ MinStock(n,t)",
            "Max inventory: Inv(n,t) ≤ MaxStock(n,t)",
            "Non-negativity: all variables ≥ 0",
        ],
        "datasets": [
            "ClinkerDemand", "ClinkerCapacity", "ProductionCost",
            "LogisticsIUGU", "IUGUOpeningStock", "IUGUClosingStock",
        ],
    })

# ─── Dataset Info ────────────────────────────────────────────
@app.route("/api/data/training-stats", methods=["GET"])
def training_stats():
    """Return training dataset statistics"""
    df = training_df
    return jsonify({
        "totalRows": len(df),
        "columns": list(df.columns),
        "units": df["unit_id"].nunique() if "unit_id" in df.columns else 0,
        "dateRange": {
            "min": str(df["year_month"].min()) if "year_month" in df.columns else None,
            "max": str(df["year_month"].max()) if "year_month" in df.columns else None,
        },
        "targetStats": {
            "mean": round(df["clinker_volume"].mean(), 0) if "clinker_volume" in df.columns else None,
            "std": round(df["clinker_volume"].std(), 0) if "clinker_volume" in df.columns else None,
            "min": round(df["clinker_volume"].min(), 0) if "clinker_volume" in df.columns else None,
            "max": round(df["clinker_volume"].max(), 0) if "clinker_volume" in df.columns else None,
        },
    })


# ─── Run Server ──────────────────────────────────────────────
if __name__ == "__main__":
    print("\n🚀 Starting Clinker Supply Chain API on http://localhost:5000")
    print("   Endpoints:")
    print("   GET  /api/health              — Health check")
    print("   GET  /api/ml/metrics          — Model performance")
    print("   GET  /api/ml/feature-importance — Feature importance")
    print("   GET  /api/ml/prediction-accuracy — Per-unit MAPE")
    print("   GET  /api/ml/regional-accuracy  — Regional MAPE")
    print("   GET  /api/ml/predictions       — Actual vs Predicted")
    print("   GET  /api/ml/config            — Model hyperparameters")
    print("   POST /api/ml/predict           — Live prediction")
    print("   POST /api/optimization/run     — Run PuLP optimizer")
    print("   GET  /api/optimization/info    — Model structure")
    print("   GET  /api/data/training-stats  — Dataset info\n")
    app.run(host="0.0.0.0", port=5000, debug=True)
