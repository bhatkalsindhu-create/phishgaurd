export type ServiceConnectionState = 'online' | 'offline' | 'degraded' | 'checking';
export type UserRole = 'user' | 'admin';
export type PredictionLabel = 'Phishing' | 'Legitimate';
export type RiskLevel = 'Low' | 'Moderate' | 'High' | 'Critical';
export type ScanType = 'url' | 'bulk' | 'email' | 'qr';
export type BlockchainStatusType = 'confirmed' | 'pending' | 'failed' | 'mismatch' | 'unavailable' | 'not_recorded';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  csrfToken: string;
}

export interface SubsystemHealth {
  status: ServiceConnectionState;
  message: string;
  version?: string;
  activeModel?: string;
  trainedAt?: string;
  networkName?: string;
  chainId?: number;
  contractAddress?: string;
  latestBlock?: number;
}

export interface SystemHealthResponse {
  backend: SubsystemHealth;
  database: SubsystemHealth;
  mlModel: SubsystemHealth;
  blockchain: SubsystemHealth;
  checkedAt: string;
}

export interface ObservedCharacteristic {
  key: string;
  label: string;
  value: string | number | boolean;
  riskSignal: 'low' | 'medium' | 'high' | 'neutral';
  description: string;
}

export interface ScanResult {
  scanId: string;
  scanType: ScanType;
  hostname: string;
  redactedUrl: string;
  urlHash: string;
  prediction: PredictionLabel;
  phishingProbability: number;
  riskScore: number;
  riskLevel: RiskLevel;
  confidence: number;
  modelName: string;
  modelVersion: string;
  createdAt: string;
  observedCharacteristics: ObservedCharacteristic[];
  recommendations: string[];
  blockchainStatus: BlockchainStatusType;
  transactionHash?: string | null;
  blockNumber?: number | null;
  recordHash?: string | null;
  scanIdHash?: string | null;
}

export interface ScanHistoryResponse {
  items: ScanResult[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BulkScanResponse {
  processedCount: number;
  errorCount: number;
  results: ScanResult[];
  errors: Array<{ input: string; error: string }>;
}

export interface EmailRuleIndicator {
  category: string;
  severity: 'high' | 'medium' | 'low';
  detail: string;
}

export interface EmailAnalyzeResponse {
  overallAssessment: string;
  extractedUrlCount: number;
  phishingUrlCount: number;
  urlAnalyses: Array<{
    redactedUrl: string;
    hostname: string;
    prediction: string;
    riskScore: number;
    riskLevel: string;
    phishingProbability: number;
    valid: boolean;
    error?: string;
  }>;
  ruleIndicators: EmailRuleIndicator[];
  recommendations: string[];
  privacyNotice: string;
}

export interface DashboardStatsResponse {
  totalUrlsScanned: number;
  phishingPredictions: number;
  legitimatePredictions: number;
  highRiskUrlsDetected: number;
  verifiedBlockchainRecords: number;
  pendingBlockchainRecords: number;
  communityReports: number;
  modelEvaluationAccuracy: number | null;
  activeModelName: string | null;
  modelVersion: string | null;
  recentScans: ScanResult[];
}

export interface DashboardActivityResponse {
  dailyActivity: Array<{ date: string; total: number; phishing: number; legitimate: number }>;
  weeklyTrends: Array<{ week: string; total: number; phishing: number; legitimate: number }>;
  blockchainActivity: Array<{ date: string; confirmed: number }>;
}

export interface ThreatDistributionResponse {
  classificationDistribution: Array<{ name: string; value: number; color: string }>;
  riskLevelDistribution: Array<{ level: string; count: number }>;
}

export interface BlockchainStatusResponse {
  connected: boolean;
  networkName: string;
  chainId: number | null;
  contractAddress: string | null;
  totalRecordedScans: number | null;
  latestBlock: number | null;
  isLocalDevNetwork: boolean;
  message?: string;
}

export interface BlockchainStatsResponse extends BlockchainStatusResponse {
  confirmedTransactionCount: number;
  averageConfirmationSeconds: number | null;
}

export interface BlockchainRecordItem {
  id: string;
  scanId: string;
  scanIdHash: string;
  urlHash: string;
  recordHash: string;
  transactionHash: string | null;
  blockNumber: number | null;
  chainId: number | null;
  contractAddress: string;
  status: BlockchainStatusType;
  gasUsed: number | null;
  confirmationDuration: number | null;
  recordedAt: string;
  prediction?: string | null;
  riskScore?: number | null;
  hostname?: string | null;
  modelVersion?: string | null;
}

export interface IntegrityVerificationResponse {
  verified: boolean;
  status: BlockchainStatusType;
  scanIdHash: string;
  recomputedHash: string;
  storedBlockchainHash: string | null;
  message: string;
  scan?: {
    scanId: string;
    hostname: string;
    redactedUrl: string;
    urlHash: string;
    prediction: PredictionLabel;
    riskScore: number;
    modelVersion: string;
    createdAt: string;
    transactionHash: string | null;
    blockNumber: number | null;
  };
  originalRecordHash?: string;
  note?: string;
}

export interface ModelMetricDetail {
  modelName: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  rocAuc: number;
  falsePositiveRate: number;
  falseNegativeRate: number;
  trainingDurationSeconds: number;
  predictionLatencyMsPerUrl: number;
  confusionMatrix: {
    truePositive: number;
    falsePositive: number;
    trueNegative: number;
    falseNegative: number;
  };
  rocCurve: Array<{ fpr: number; tpr: number }>;
  isProduction: boolean;
}

export interface MlMetricsResponse {
  dataset: {
    name: string;
    sourceUrl: string;
    citation: string;
    license: string;
    splitStrategy: string;
    totalSamples: number;
    trainingSamples: number;
    validationSamples: number;
    testingSamples: number;
    legitimateSamples: number;
    phishingSamples: number;
    featureCount: number;
    phishingRatio: number;
  };
  activeModel: {
    name: string;
    version: string;
    trainedAt: string;
    selectionCriterion: string;
    classificationThreshold: number;
    accuracy: number;
    precision: number;
    recall: number;
    f1Score: number;
    rocAuc: number;
    trainingDurationSeconds: number;
    predictionLatencyMsPerUrl: number;
  };
  models: ModelMetricDetail[];
  confusionMatrix: {
    truePositive: number;
    falsePositive: number;
    trueNegative: number;
    falseNegative: number;
  };
  featureImportance: Array<{ feature: string; label: string; importance: number }>;
  supportsFeatureImportance: boolean;
  featureImportanceNote: string;
}

export interface ThreatReportItem {
  id: string;
  redactedDomain: string;
  category: string;
  description: string;
  status: 'pending' | 'reviewed' | 'rejected';
  moderationNotes: string | null;
  scanId: string | null;
  createdAt: string;
  moderatedAt: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  notifyScanComplete: boolean;
  notifyHighRisk: boolean;
  notifyBlockchain: boolean;
  notifyReports: boolean;
  defaultBlockchainRecord: boolean;
}
