// AEO-Lens Types

export interface ContentInput {
  text: string;
  title?: string;
  headings?: Heading[];
  paragraphs?: Paragraph[];
  lists?: List[];
  links?: Link[];
  sentences?: string[];
  citations?: Citation[];
  quotes?: string[];
  dataPoints?: string[];
  hasSchemaMarkup?: boolean;
  schemaTypes?: string[];
  hasFAQ?: boolean;
  faqPairs?: FAQPair[];
  lastModified?: string | null;
  datePublished?: string | null;
  initialHtmlText?: string;
  headingParagraphPairs?: HeadingParagraphPair[];
}

export interface Heading {
  level: number;
  text: string;
}

export interface Paragraph {
  text: string;
  index: number;
}

export interface List {
  type: 'ul' | 'ol';
  items: string[];
}

export interface Link {
  url: string;
  text: string;
  context?: string;
}

export interface Citation {
  type: string;
  text: string;
}

export interface FAQPair {
  question: string;
  answer: string;
}

export interface HeadingParagraphPair {
  heading: string;
  content: string;
  wordCount: number;
  isQuestion: boolean;
}

export interface PersonaConfig {
  name: string;
  fkIdeal: { min: number; max: number };
  sentenceLenIdeal: { min: number; max: number };
  wordCountMin: number;
}

export type PersonaType = 'consumer' | 'technical' | 'c-suite';

export interface AnalysisWeights {
  clarity: number;
  attribution: number;
  structure: number;
  hallucination: number;
  citation: number;
  retrievability: number;
}

export interface ClarityResult {
  score: number;
  details: {
    fleschKincaid: string;
    avgSentenceLength: string;
    repetitivePhrases: number;
    wordCount: number;
    topKeywords: KeywordCount[];
  };
  recommendations: string[];
}

export interface KeywordCount {
  word: string;
  count: number;
}

export interface AttributionResult {
  score: number;
  details: {
    externalLinks: number;
    credibilityIndicators: number;
    hasDateInfo: boolean;
  };
  recommendations: string[];
}

export interface StructureResult {
  score: number;
  details: {
    headingCount: number;
    listCount: number;
    hasFAQ: boolean;
    hasSchemaMarkup: boolean;
  };
  recommendations: string[];
}

export interface AmbiguityIssue {
  pronoun: string;
  position: number;
  context: string;
  pronounIndexInContext: number;
}

export interface AmbiguityResult {
  score: number;
  issues: AmbiguityIssue[];
  totalIssues: number;
  density: string;
}

export interface DataGap {
  sentence: string;
  claim: string;
}

export interface HallucinationResult {
  score: number;
  ambiguity: AmbiguityResult;
  dataGaps: DataGap[];
  recommendations: string[];
}

export interface CitationResult {
  score: number;
  details: {
    expertQuotes: number;
    dataPoints: number;
    citations: number;
    sourceLinks: number;
  };
  recommendations: string[];
}

export interface RetrievabilityResult {
  score: number;
  status: 'good' | 'warning' | 'bad';
  warning: string | null;
  initialWordCount: number;
}

export interface SchemaInfo {
  type: string;
  label: string;
  icon: string;
  detected: boolean;
}

export interface SchemaValidationResult {
  schemas: SchemaInfo[];
  detectedCount: number;
  hasPrioritySchema: boolean;
  allDetectedTypes: string[];
  score: number;
  hasFAQContent: boolean;
  hasFAQSchema: boolean;
  faqPairs: FAQPair[];
  generatedFAQSchema: string | null;
  hasHowToContent: boolean;
  hasHowToSchema: boolean;
  generatedHowToSchema: string | null;
}

export interface ChunkInfo {
  heading: string;
  content: string;
  wordCount: number;
  isQuestion: boolean;
}

export interface ChunksResult {
  totalPairs: number;
  goodChunks: ChunkInfo[];
  questionChunks: number;
  score: number;
}

export interface EntityCount {
  entity: string;
  count: number;
}

export interface TopicClusterMatch {
  cluster: string;
  score: number;
  matches: string[];
  missing: string[];
}

export interface MockSummaryResult {
  summary: string;
  confidence: number;
  warnings: string[];
  canSummarize: boolean;
}

export interface CiteableSentenceResult {
  text: string;
  score: number;
  rating: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface AEOAnalysisResult {
  overall: number;
  clarity: ClarityResult;
  attribution: AttributionResult;
  structure: StructureResult;
  hallucination: HallucinationResult;
  citation: CitationResult;
  retrievability: RetrievabilityResult;
  schemaValidation: SchemaValidationResult;
  chunks: ChunksResult;
  entities: EntityCount[];
  topicCluster: TopicClusterMatch | null;
  mockSummary: MockSummaryResult;
  citeableSentence: CiteableSentenceResult;
  allRecommendations: string[];
}

export interface AEOAnalyzerOptions {
  persona?: PersonaType;
  weights?: Partial<AnalysisWeights>;
}

// Vague Claims Detection
export interface VagueClaim {
  sentence: string;
  vagueWord: string;
  suggestion: string;
}

export interface VagueClaimsResult {
  claims: VagueClaim[];
  count: number;
  score: number;
}

// Claim-Evidence Structure
export interface ClaimEvidencePair {
  claim: string;
  hasNumber: boolean;
  hasLink: boolean;
  hasCitation: boolean;
  score: number;
}

export interface ClaimEvidenceResult {
  pairs: ClaimEvidencePair[];
  wellSupportedCount: number;
  totalClaims: number;
  score: number;
}

// Self-Contained Answer Blocks (90-120 words)
export interface AnswerBlock {
  heading: string;
  content: string;
  wordCount: number;
  hasKeyEntities: boolean;
  isOptimalLength: boolean;
  score: number;
}

export interface AnswerBlocksResult {
  blocks: AnswerBlock[];
  optimalBlocks: number;
  totalBlocks: number;
  score: number;
}

// Robots.txt AI Bot Validation
export interface AIBotPermission {
  bot: string;
  allowed: boolean;
  rule?: string;
}

export interface RobotsTxtResult {
  hasRobotsTxt: boolean;
  aiBots: AIBotPermission[];
  hasLlmsTxt: boolean;
  score: number;
  recommendations: string[];
}

// Main AEO Audit Result
export interface AEOAuditResult {
  trustScore: number;
  hallucinationRisk: number;
  extractability: number;
  structureScore: number;
  overallScore: number;
  actionableFixes: string[];
  details: {
    vagueClaims: VagueClaimsResult;
    claimEvidence: ClaimEvidenceResult;
    answerBlocks: AnswerBlocksResult;
    ambiguity: AmbiguityResult;
    robotsTxt?: RobotsTxtResult;
    // Additional details for CLI display
    wordCount?: number;
    fleschKincaid?: number;
    headingCount?: number;
    externalLinks?: number;
    dataPoints?: number;
    schemaTypes?: string[];
    hasFAQ?: boolean;
    entities?: EntityCount[];
    topicCluster?: TopicClusterMatch | null;
    citeableSentence?: CiteableSentenceResult;
    mockSummary?: MockSummaryResult;
  };
}

// Answer-First Grading
export interface AnswerFirstResult {
  score: number;
  firstParagraphHasAnswer: boolean;
  answerPosition: 'first' | 'second' | 'buried' | 'not-found';
  keyInfoInLead: string[];
  recommendations: string[];
}
