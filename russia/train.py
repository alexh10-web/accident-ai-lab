import argparse, json
from pathlib import Path
import numpy as np
import pandas as pd
import joblib
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.pipeline import make_pipeline
from sklearn.metrics import average_precision_score, roc_auc_score, f1_score, brier_score_loss
from catboost import CatBoostClassifier
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier

def main():
    p = argparse.ArgumentParser()
    p.add_argument("data", type=Path)
    p.add_argument("--date", required=True)
    p.add_argument("--target", required=True, help="Binary 0/1 target defined before training")
    p.add_argument("--features", nargs="+", required=True, help="Only pre-event predictors")
    p.add_argument("--validation-year", type=int, default=2025)
    p.add_argument("--test-year", type=int, default=2026)
    p.add_argument("--output", type=Path, default=Path("russia/artifacts"))
    a = p.parse_args()
    if a.validation_year >= a.test_year or a.target in a.features or a.date in a.features:
        p.error("Invalid split or feature selection")
    d = pd.read_parquet(a.data) if a.data.suffix == ".parquet" else pd.read_csv(a.data, sep=None, engine="python")
    dates = pd.to_datetime(d[a.date], errors="coerce")
    y = pd.to_numeric(d[a.target], errors="coerce")
    valid = dates.notna() & y.isin([0,1])
    d, dates, y = d.loc[valid], dates.loc[valid], y.loc[valid].astype(int)
    X = d[a.features].copy()
    X["calendar_hour_sin"] = np.sin(2*np.pi*dates.dt.hour/24)
    X["calendar_hour_cos"] = np.cos(2*np.pi*dates.dt.hour/24)
    X["calendar_weekday"] = dates.dt.dayofweek
    X["calendar_month"] = dates.dt.month
    cat = X.select_dtypes(exclude="number").columns.tolist()
    num = [c for c in X if c not in cat]
    for c in cat:
        X[c] = X[c].fillna("unknown").astype(str)
    train = dates.dt.year < a.validation_year
    val = dates.dt.year == a.validation_year
    test = dates.dt.year == a.test_year
    for mask in (train,val,test):
        if y[mask].nunique() != 2:
            raise ValueError("Each chronological split must contain both classes")
    models = {
        "catboost": CatBoostClassifier(iterations=300, depth=6, verbose=False, random_seed=42, thread_count=4),
        "xgboost": XGBClassifier(n_estimators=300, max_depth=6, learning_rate=.05, random_state=42, n_jobs=4),
        "lightgbm": LGBMClassifier(n_estimators=300, learning_rate=.05, random_state=42, n_jobs=4, verbosity=-1)
    }
    def metrics(yy, pp):
        return dict(pr_auc=float(average_precision_score(yy,pp)), roc_auc=float(roc_auc_score(yy,pp)), f1=float(f1_score(yy,pp>=.5)), brier=float(brier_score_loss(yy,pp)))
    results, fitted = {}, {}
    for name, model in models.items():
        prep = ColumnTransformer([("categorical", OneHotEncoder(handle_unknown="ignore"),cat),("numeric","passthrough",num)])
        pipe = make_pipeline(prep,model)
        pipe.fit(X[train],y[train])
        results[name] = metrics(y[val],pipe.predict_proba(X[val])[:,1])
        fitted[name] = pipe
    best = max(results,key=lambda n: results[n]["pr_auc"])
    report = {"validation":results,"winner":best,"test":metrics(y[test],fitted[best].predict_proba(X[test])[:,1]),"rows":{k:int(m.sum()) for k,m in [("train",train),("validation",val),("test",test)]}}
    a.output.mkdir(parents=True,exist_ok=True)
    joblib.dump({"model":fitted[best],"features":list(X.columns),"raw_features":a.features},a.output/"model.joblib")
    (a.output/"metrics.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))

if __name__ == "__main__":
    main()
