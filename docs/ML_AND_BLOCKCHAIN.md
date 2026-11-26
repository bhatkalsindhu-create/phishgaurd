# PhishGuard — Machine Learning & Blockchain Specification

---

## 1. UCI PhiUSIIL Dataset Curation & Debiasing (`ml/train.py`, `ml/feature_extraction.py`)

- **Source Dataset:** UCI Machine Learning Repository — **PhiUSIIL Phishing URL Dataset** (`DOI: 10.24432/C55D0Q`, CC BY 4.0).
- **Target Normalization:** Raw dataset labels encode `1 = Legitimate` and `0 = Phishing`. PhishGuard normalizes the training target cleanly to **`0 = Legitimate` and `1 = Phishing`**.
- **Balanced Working Subset (`quick_balanced`):** **30,000** URLs (`15,000` legitimate, `15,000` phishing).
- **Data Leakage & Shortcut Prevention:**
  - Stratified random row splits leak near-identical domains across train and test sets, while raw root-homepage datasets bias classifiers to penalize any URL containing path depth (`path_length > 0`) or treat `https://` trivially.
  - PhishGuard splits by registrable domain (`GroupShuffleSplit`, 70% train / 15% validation / 15% test: **20,624 training**, **5,200 validation**, **4,176 testing** samples) and restricts model inputs strictly to **17 non-path-leaking host/lexical security features + domain-only character n-grams (`char_wb`, 3–5 grams)**.
  - Meanwhile, the `/scanner` UI transparently displays **16 observed URL characteristics** for educational clarity without fabricating predictions.

---

## 2. Held-Out Test Set Benchmark (`Testing Samples = 4,176`)

| Metric | Logistic Regression (`v2.0.0`, **Active Model**) | Random Forest (`v2.0.0`) |
| :--- | :---: | :---: |
| **Accuracy** | **0.8420** | 0.8386 |
| **Precision** | 0.9110 | **0.9431** |
| **Recall** | **0.7585** | 0.7212 |
| **F1-Score** | **0.8278** | 0.8173 |
| **ROC-AUC** | **0.9051** | 0.8986 |
| **False Positive Rate** | 0.0743 | **0.0436** |
| **False Negative Rate** | **0.2415** | 0.2788 |
| **Training Time (s)** | 1.062 s | 1.240 s |
| **Inference Latency / URL** | 0.0339 ms | 0.0425 ms |

- **Active Model Selection:** Logistic Regression (`v2.0.0`) was selected automatically on highest validation F1-score (**0.8448** on the 5,200-sample validation set).
- **Confusion Matrix (Logistic Regression on 4,176 test URLs):** `TP = 1,586`, `FP = 155`, `TN = 1,930`, `FN = 505`.
- **Confusion Matrix (Random Forest on 4,176 test URLs):** `TP = 1,508`, `FP = 91`, `TN = 1,994`, `FN = 583`.
- **Top Random Forest Feature Importances:**
  1. `char_ngrams_tfidf` (`0.6110`)
  2. `digit_ratio` (`0.1198`)
  3. `subdomain_count` (`0.0878`)
  4. `domain_entropy` (`0.0443`)
  5. `domain_length` (`0.0356`)
  6. `hyphen_count` (`0.0344`)
  7. `suspicious_tld` (`0.0325`)
  8. `suspicious_keyword_count` (`0.0147`)

Generated plots saved under `ml/experiments/`: `model_comparison.png`, `roc_curves.png`, `confusion_matrices.png`, and `feature_importance.png`.

---

## 3. Reproducible Research Experiments (`ml/run_experiments.py`)

| Exp # | Experiment Description | Verified Output Metric |
| :--- | :--- | :--- |
| **Exp 1** | Logistic Regression Phishing Classification | Accuracy `0.8420`, F1 `0.8278`, ROC-AUC `0.9051` |
| **Exp 2** | Random Forest Phishing Classification | Accuracy `0.8386`, F1 `0.8173`, ROC-AUC `0.8986` |
| **Exp 3** | Model Comparison on Held-Out Domain Split | Winner: `Logistic Regression` (`4,176` test URLs) |
| **Exp 4** | Confusion Matrix & ROC-AUC Evaluation | LR AUC `0.9051` vs RF AUC `0.8986` |
| **Exp 5** | Global Feature Importance (Random Forest) | `char_ngrams_tfidf` (`0.611`), `digit_ratio` (`0.1198`) |
| **Exp 6** | Blockchain Transaction Creation & Retrieval | `connected: true`, block `2`, `originalVerificationMatched: true` |
| **Exp 7** | Tamper-Evident Integrity Check (Original vs Modified) | `originalMatched: true`, `modifiedMatched: false`, `modifiedStatus: mismatch` |
| **Exp 8** | Live FastAPI Prediction End-to-End Response Time | Avg `11.86 ms`, Min `5.87 ms`, Max `33.12 ms` |
| **Exp 9** | Ethereum Gas Consumption & Confirmation Latency | `252,237` gas, `0.0141 s` confirmation duration |
| **Exp 10** | Security Validation & Authorization Controls | Unauth dashboard `401`, non-admin `/admin/stats` `403`, `javascript:` URL `400` |

---

## 4. Smart Contract & Canonical Hash Specification (`blockchain/contracts/PhishGuardRegistry.sol`)

- **Network & Chain:** Local Hardhat Ethereum JSON-RPC (`http://127.0.0.1:8545`, `chainId = 31337`).
- **On-Chain Fields Stored per `bytes32 scanIdHash`:**
  - `bytes32 scanIdHash` (`SHA-256` of `scanId`)
  - `bytes32 urlHash` (`SHA-256` of validated URL — raw malicious links or PII are never stored on-chain)
  - `bytes32 recordHash` (`SHA-256` over sorted-key canonical JSON of `{scanId, urlHash, prediction, phishingProbability, riskScore, modelVersion, createdAt}`)
  - `string prediction` (`Legitimate` or `Phishing`)
  - `uint8 riskScore` (`0..100`)
  - `uint256 timestamp` (`block.timestamp`)
  - `address recorder` (`msg.sender`, gated by `onlyAuthorized`)
- **Tamper-Evident Properties:** Append-only mappings reject duplicate `scanIdHash` submissions, disallow mutation/deletion after confirmation, and expose `verifyRecordHash(bytes32 scanIdHash, bytes32 candidateRecordHash)` for deterministic verification against database state.
