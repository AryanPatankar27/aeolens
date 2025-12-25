// AEO-Lens - AI Engine Optimization Analyzer
// npm package for analyzing content for AI readability and optimization

export { AEOAnalyzer } from './analyzer';
export { extractFromHTML, extractFromDocument, extractFromText } from './extractor';
export { PERSONAS, DEFAULT_WEIGHTS, TOPIC_CLUSTERS, PRIORITY_SCHEMAS } from './constants';

// Advanced analysis functions
export {
  detectVagueClaims,
  scoreClaimEvidence,
  auditAnswerBlocks,
  validateRobotsTxt,
  detectAmbiguity,
  aeoAudit,
  aeoAuditWithRobots,
  gradeAnswerFirst
} from './advanced';

// Re-export all types
export type {
  ContentInput,
  Heading,
  Paragraph,
  List,
  Link,
  Citation,
  FAQPair,
  HeadingParagraphPair,
  PersonaConfig,
  PersonaType,
  AnalysisWeights,
  AEOAnalysisResult,
  ClarityResult,
  AttributionResult,
  StructureResult,
  HallucinationResult,
  CitationResult,
  RetrievabilityResult,
  SchemaValidationResult,
  ChunksResult,
  EntityCount,
  TopicClusterMatch,
  MockSummaryResult,
  CiteableSentenceResult,
  AmbiguityResult,
  AmbiguityIssue,
  DataGap,
  KeywordCount,
  AEOAnalyzerOptions,
  // New types
  VagueClaim,
  VagueClaimsResult,
  ClaimEvidencePair,
  ClaimEvidenceResult,
  AnswerBlock,
  AnswerBlocksResult,
  AIBotPermission,
  RobotsTxtResult,
  AEOAuditResult,
  AnswerFirstResult
} from './types';

// Convenience function for quick analysis
import { AEOAnalyzer } from './analyzer';
import { extractFromText } from './extractor';
import type { AEOAnalysisResult, PersonaType } from './types';

/**
 * Quick analyze function for simple text analysis
 * @param text - The text content to analyze
 * @param options - Optional configuration
 * @returns AEO analysis results
 */
export function analyzeText(
  text: string,
  options: { persona?: PersonaType; title?: string } = {}
): AEOAnalysisResult {
  const analyzer = new AEOAnalyzer({ persona: options.persona });
  const content = extractFromText(text, { title: options.title });
  return analyzer.analyze(content);
}

// Default export
export default AEOAnalyzer;
