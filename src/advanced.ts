/**
 * Advanced AEO Analysis Functions
 * - Vague Claims Detection
 * - Claim-Evidence Structure Scoring
 * - Self-Contained Answer Blocks (90-120 words)
 * - Robots.txt AI Bot Validation
 * - Main aeoAudit() function
 */

import type {
  ContentInput,
  VagueClaim,
  VagueClaimsResult,
  ClaimEvidencePair,
  ClaimEvidenceResult,
  AnswerBlock,
  AnswerBlocksResult,
  AIBotPermission,
  RobotsTxtResult,
  AEOAuditResult,
  AmbiguityResult
} from './types';

// Vague words that need quantification
const VAGUE_WORDS = [
  { word: 'significant', suggestion: 'Use specific numbers (e.g., "35% increase")' },
  { word: 'significantly', suggestion: 'Use specific numbers (e.g., "35% increase")' },
  { word: 'many', suggestion: 'Specify the quantity (e.g., "over 500 users")' },
  { word: 'most', suggestion: 'Use percentages (e.g., "78% of respondents")' },
  { word: 'some', suggestion: 'Specify the quantity or percentage' },
  { word: 'few', suggestion: 'Specify the exact number' },
  { word: 'several', suggestion: 'Specify the exact number' },
  { word: 'numerous', suggestion: 'Specify the quantity' },
  { word: 'various', suggestion: 'List the specific items' },
  { word: 'often', suggestion: 'Use frequency data (e.g., "in 7 out of 10 cases")' },
  { word: 'rarely', suggestion: 'Use frequency data (e.g., "less than 5% of the time")' },
  { word: 'sometimes', suggestion: 'Use frequency data' },
  { word: 'usually', suggestion: 'Use percentages (e.g., "in 80% of cases")' },
  { word: 'generally', suggestion: 'Be specific about when/where this applies' },
  { word: 'typically', suggestion: 'Use specific data or examples' },
  { word: 'substantial', suggestion: 'Quantify the amount' },
  { word: 'considerable', suggestion: 'Quantify the amount' },
  { word: 'largely', suggestion: 'Use percentages' },
  { word: 'mostly', suggestion: 'Use percentages' },
  { word: 'approximately', suggestion: 'Use exact figures when possible' },
  { word: 'about', suggestion: 'Use exact figures when possible' },
  { word: 'around', suggestion: 'Use exact figures when possible' },
  { word: 'nearly', suggestion: 'Use exact figures' },
  { word: 'almost', suggestion: 'Use exact figures' },
  { word: 'a lot', suggestion: 'Specify the quantity' },
  { word: 'lots of', suggestion: 'Specify the quantity' },
  { word: 'plenty of', suggestion: 'Specify the quantity' }
];

/**
 * Detect vague claims that lack quantification
 * Flags words like "significant", "many", "most" without nearby numbers
 */
export function detectVagueClaims(text: string): VagueClaimsResult {
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
  const claims: VagueClaim[] = [];

  sentences.forEach(sentence => {
    const sentenceLower = sentence.toLowerCase();
    
    VAGUE_WORDS.forEach(({ word, suggestion }) => {
      const wordRegex = new RegExp(`\\b${word}\\b`, 'i');
      if (wordRegex.test(sentenceLower)) {
        // Check if there's a number nearby (within the same sentence)
        const hasNumber = /\d+(?:\.\d+)?%?|\$[\d,]+/.test(sentence);
        
        if (!hasNumber) {
          claims.push({
            sentence: sentence.trim().substring(0, 150),
            vagueWord: word,
            suggestion
          });
        }
      }
    });
  });

  // Deduplicate by sentence
  const uniqueClaims = claims.filter((claim, index, self) =>
    index === self.findIndex(c => c.sentence === claim.sentence)
  );

  const score = Math.max(0, 100 - (uniqueClaims.length * 10));

  return {
    claims: uniqueClaims.slice(0, 10),
    count: uniqueClaims.length,
    score
  };
}

/**
 * Score content based on Claim-Evidence structure
 * Rewards paragraphs with: numerical stat + declarative verb + external link/citation
 */
export function scoreClaimEvidence(content: ContentInput): ClaimEvidenceResult {
  const paragraphs = content.paragraphs || [];
  const links = content.links || [];
  const citations = content.citations || [];
  const pairs: ClaimEvidencePair[] = [];

  // Declarative verbs that indicate claims
  const declarativeVerbs = [
    'increased', 'decreased', 'grew', 'declined', 'rose', 'fell',
    'improved', 'reduced', 'expanded', 'contracted', 'doubled', 'tripled',
    'shows', 'indicates', 'demonstrates', 'proves', 'reveals', 'suggests',
    'found', 'discovered', 'reported', 'confirmed', 'achieved', 'reached'
  ];

  paragraphs.forEach(para => {
    const text = para.text;
    const textLower = text.toLowerCase();

    // Check for declarative verbs
    const hasDeclarativeVerb = declarativeVerbs.some(verb => 
      new RegExp(`\\b${verb}\\b`, 'i').test(textLower)
    );

    if (hasDeclarativeVerb) {
      // Check for numerical data
      const hasNumber = /\d+(?:\.\d+)?%|\$[\d,]+(?:\.\d{2})?|\d+x|\d+\s*(?:million|billion|thousand)/i.test(text);
      
      // Check for link in context
      const hasLink = links.some(link => 
        text.includes(link.text) || (link.context && link.context.includes(text.substring(0, 50)))
      );
      
      // Check for citation
      const hasCitation = citations.some(cite => 
        text.includes(cite.text.substring(0, 30))
      ) || /<cite|blockquote|"[^"]{20,}"/i.test(text);

      let score = 0;
      if (hasNumber) score += 40;
      if (hasLink) score += 35;
      if (hasCitation) score += 25;

      pairs.push({
        claim: text.substring(0, 200),
        hasNumber,
        hasLink,
        hasCitation,
        score
      });
    }
  });

  const wellSupportedCount = pairs.filter(p => p.score >= 75).length;
  const totalScore = pairs.length > 0 
    ? Math.round(pairs.reduce((sum, p) => sum + p.score, 0) / pairs.length)
    : 0;

  return {
    pairs: pairs.slice(0, 10),
    wellSupportedCount,
    totalClaims: pairs.length,
    score: totalScore
  };
}

/**
 * Audit content for Self-Contained Answer Blocks
 * Optimal: H2/H3 header + direct answer (90-120 words) with key entities
 */
export function auditAnswerBlocks(content: ContentInput): AnswerBlocksResult {
  const pairs = content.headingParagraphPairs || [];
  const blocks: AnswerBlock[] = [];

  pairs.forEach(pair => {
    const wordCount = pair.wordCount;
    const isOptimalLength = wordCount >= 90 && wordCount <= 120;
    const isAcceptableLength = wordCount >= 60 && wordCount <= 150;

    if (!isAcceptableLength) return;

    // Check for key entities (proper nouns, acronyms)
    const entities = pair.content.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
    const acronyms = pair.content.match(/\b[A-Z]{2,6}\b/g) || [];
    const hasKeyEntities = entities.length >= 2 || acronyms.length >= 1;

    // Check if content starts with a direct answer (not a pronoun)
    const firstWord = pair.content.split(/\s+/)[0]?.toLowerCase() || '';
    const startsDirectly = !['it', 'this', 'that', 'they', 'these', 'those', 'however', 'but', 'and'].includes(firstWord);

    let score = 0;
    if (isOptimalLength) score += 40;
    else if (isAcceptableLength) score += 20;
    if (hasKeyEntities) score += 30;
    if (startsDirectly) score += 20;
    if (pair.isQuestion) score += 10;

    blocks.push({
      heading: pair.heading,
      content: pair.content.substring(0, 200),
      wordCount,
      hasKeyEntities,
      isOptimalLength,
      score
    });
  });

  const optimalBlocks = blocks.filter(b => b.isOptimalLength && b.score >= 70).length;
  const avgScore = blocks.length > 0
    ? Math.round(blocks.reduce((sum, b) => sum + b.score, 0) / blocks.length)
    : 0;

  return {
    blocks: blocks.slice(0, 10),
    optimalBlocks,
    totalBlocks: blocks.length,
    score: avgScore
  };
}

/**
 * Answer-First Grading
 * Checks if the main answer/value proposition is in the first paragraph (not buried)
 */
export interface AnswerFirstResult {
  score: number;
  firstParagraphHasAnswer: boolean;
  answerPosition: 'first' | 'second' | 'buried' | 'not-found';
  keyInfoInLead: string[];
  recommendations: string[];
}

export function gradeAnswerFirst(content: ContentInput): AnswerFirstResult {
  const paragraphs = content.paragraphs || [];
  const text = content.text || '';
  const title = content.title || '';
  
  const result: AnswerFirstResult = {
    score: 0,
    firstParagraphHasAnswer: false,
    answerPosition: 'not-found',
    keyInfoInLead: [],
    recommendations: []
  };

  if (paragraphs.length === 0) {
    result.recommendations.push('Add structured paragraphs to your content');
    return result;
  }

  // Key indicators of "answer" content
  const answerIndicators = {
    hasNumber: /\d+(?:\.\d+)?%|\$[\d,]+|\d+\s*(?:million|billion|x)/i,
    hasDefinition: /\bis\s+(?:a|an|the)\b|\bmeans?\b|\brefers?\s+to\b/i,
    hasDirectAnswer: /^(?:yes|no|the\s+answer|to\s+do\s+this|you\s+(?:can|should|need))/i,
    hasKeyEntity: /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/,
    hasActionVerb: /\b(?:use|create|build|implement|start|begin|first|step)\b/i
  };

  // Check first 3 paragraphs
  for (let i = 0; i < Math.min(3, paragraphs.length); i++) {
    const para = paragraphs[i].text;
    let paraScore = 0;
    const foundIndicators: string[] = [];

    if (answerIndicators.hasNumber.test(para)) {
      paraScore += 25;
      foundIndicators.push('data/statistics');
    }
    if (answerIndicators.hasDefinition.test(para)) {
      paraScore += 20;
      foundIndicators.push('definition');
    }
    if (answerIndicators.hasDirectAnswer.test(para)) {
      paraScore += 30;
      foundIndicators.push('direct answer');
    }
    if (answerIndicators.hasKeyEntity.test(para)) {
      paraScore += 15;
      foundIndicators.push('key entities');
    }
    if (answerIndicators.hasActionVerb.test(para)) {
      paraScore += 10;
      foundIndicators.push('action guidance');
    }

    // First paragraph bonus
    if (i === 0 && paraScore >= 30) {
      result.firstParagraphHasAnswer = true;
      result.answerPosition = 'first';
      result.score = Math.min(100, paraScore + 30);
      result.keyInfoInLead = foundIndicators;
      break;
    } else if (i === 1 && paraScore >= 30) {
      result.answerPosition = 'second';
      result.score = Math.min(100, paraScore + 10);
      result.keyInfoInLead = foundIndicators;
      result.recommendations.push('Move key information to the first paragraph for better AI extraction');
      break;
    } else if (i === 2 && paraScore >= 30) {
      result.answerPosition = 'buried';
      result.score = Math.max(20, paraScore - 20);
      result.keyInfoInLead = foundIndicators;
      result.recommendations.push('Your main answer is buried in paragraph 3 - AI may miss it');
      result.recommendations.push('Lead with your key value proposition or answer');
      break;
    }
  }

  if (result.answerPosition === 'not-found') {
    result.score = 10;
    result.recommendations.push('No clear answer found in first 3 paragraphs');
    result.recommendations.push('Add specific data, definitions, or direct answers to your lead');
  }

  // Check if first paragraph starts with filler
  const firstPara = paragraphs[0]?.text.toLowerCase() || '';
  const fillerStarts = [
    'in this article', 'in this post', 'in this guide',
    'today we', 'have you ever', 'are you looking',
    'welcome to', 'thanks for', 'let me tell you'
  ];
  
  if (fillerStarts.some(filler => firstPara.startsWith(filler))) {
    result.score = Math.max(0, result.score - 20);
    result.recommendations.push('Avoid filler introductions - start with the answer');
  }

  return result;
}

/**
 * Validate robots.txt for AI bot permissions
 * Checks for GPTBot, ClaudeBot, Google-Extended, etc.
 */
export async function validateRobotsTxt(url: string): Promise<RobotsTxtResult> {
  const AI_BOTS = [
    { name: 'GPTBot', userAgent: 'GPTBot' },
    { name: 'ChatGPT-User', userAgent: 'ChatGPT-User' },
    { name: 'ClaudeBot', userAgent: 'ClaudeBot' },
    { name: 'Claude-Web', userAgent: 'Claude-Web' },
    { name: 'Google-Extended', userAgent: 'Google-Extended' },
    { name: 'Googlebot', userAgent: 'Googlebot' },
    { name: 'Bingbot', userAgent: 'bingbot' },
    { name: 'PerplexityBot', userAgent: 'PerplexityBot' },
    { name: 'Amazonbot', userAgent: 'Amazonbot' },
    { name: 'FacebookBot', userAgent: 'FacebookBot' }
  ];

  const result: RobotsTxtResult = {
    hasRobotsTxt: false,
    aiBots: [],
    hasLlmsTxt: false,
    score: 0,
    recommendations: []
  };

  try {
    const baseUrl = new URL(url);
    const robotsUrl = `${baseUrl.protocol}//${baseUrl.host}/robots.txt`;
    const llmsUrl = `${baseUrl.protocol}//${baseUrl.host}/llms.txt`;

    // Fetch robots.txt
    const robotsResponse = await fetch(robotsUrl);
    if (robotsResponse.ok) {
      result.hasRobotsTxt = true;
      const robotsContent = await robotsResponse.text();
      
      // Parse robots.txt for each AI bot
      AI_BOTS.forEach(bot => {
        const permission = parseRobotsForBot(robotsContent, bot.userAgent);
        result.aiBots.push({
          bot: bot.name,
          allowed: permission.allowed,
          rule: permission.rule
        });
      });
    }

    // Check for llms.txt
    try {
      const llmsResponse = await fetch(llmsUrl);
      result.hasLlmsTxt = llmsResponse.ok;
    } catch {
      result.hasLlmsTxt = false;
    }

    // Calculate score
    const allowedBots = result.aiBots.filter(b => b.allowed).length;
    const totalBots = result.aiBots.length;
    
    result.score = totalBots > 0 ? Math.round((allowedBots / totalBots) * 100) : 50; // Default 50 if no robots.txt

    // Generate recommendations
    if (!result.hasRobotsTxt) {
      result.recommendations.push('Add a robots.txt file to control crawler access');
    }
    
    const blockedAI = result.aiBots.filter(b => !b.allowed && ['GPTBot', 'ClaudeBot', 'Google-Extended'].includes(b.bot));
    if (blockedAI.length > 0) {
      result.recommendations.push(`Consider allowing ${blockedAI.map(b => b.bot).join(', ')} for AI visibility`);
    }

    if (!result.hasLlmsTxt) {
      result.recommendations.push('Consider adding llms.txt for LLM-specific instructions');
    }

  } catch (error) {
    result.recommendations.push('Could not fetch robots.txt - ensure the URL is accessible');
  }

  return result;
}

/**
 * Parse robots.txt content for a specific user agent
 */
function parseRobotsForBot(robotsContent: string, userAgent: string): { allowed: boolean; rule?: string } {
  const lines = robotsContent.split('\n');
  let currentAgent = '';
  let isTargetAgent = false;
  let allowed = true;
  let rule: string | undefined;

  for (const line of lines) {
    const trimmed = line.trim().toLowerCase();
    
    if (trimmed.startsWith('user-agent:')) {
      currentAgent = trimmed.replace('user-agent:', '').trim();
      isTargetAgent = currentAgent === '*' || currentAgent.toLowerCase() === userAgent.toLowerCase();
    } else if (isTargetAgent) {
      if (trimmed.startsWith('disallow:')) {
        const path = trimmed.replace('disallow:', '').trim();
        if (path === '/' || path === '') {
          allowed = path !== '/';
          rule = line.trim();
        }
      } else if (trimmed.startsWith('allow:')) {
        const path = trimmed.replace('allow:', '').trim();
        if (path === '/') {
          allowed = true;
          rule = line.trim();
        }
      }
    }
  }

  return { allowed, rule };
}

/**
 * Detect ambiguous pronouns (dangling pronouns >15 words from proper noun)
 */
export function detectAmbiguity(text: string): AmbiguityResult {
  const pronouns = ['it', 'they', 'them', 'this', 'that', 'she', 'he', 'these', 'those', 'which', 'who'];
  const words = text.split(/\s+/);
  const issues: { pronoun: string; position: number; context: string; pronounIndexInContext: number }[] = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i].toLowerCase().replace(/[^a-z]/g, '');
    if (pronouns.includes(word)) {
      let foundProperNoun = false;
      const lookbackStart = Math.max(0, i - 15);

      for (let j = i - 1; j >= lookbackStart; j--) {
        const prevWord = words[j];
        if (/^[A-Z][a-z]+/.test(prevWord)) {
          const isAtSentenceStart = j === 0 || /[.!?]$/.test(words[j - 1]);
          if (!isAtSentenceStart) {
            foundProperNoun = true;
            break;
          }
        }
      }

      if (!foundProperNoun) {
        const contextStart = Math.max(0, i - 5);
        const contextEnd = Math.min(words.length, i + 6);
        issues.push({
          pronoun: word,
          position: i,
          context: words.slice(contextStart, contextEnd).join(' '),
          pronounIndexInContext: i - contextStart
        });
      }
    }
  }

  const wordCount = words.length;
  const riskPercent = Math.min(100, issues.length * 5);

  return {
    score: riskPercent,
    issues: issues.slice(0, 10),
    totalIssues: issues.length,
    density: wordCount > 0 ? (issues.length / wordCount * 100).toFixed(2) : '0'
  };
}

/**
 * Main AEO Audit function
 * Returns comprehensive audit with trustScore, hallucinationRisk, extractability, and actionableFixes
 */
export function aeoAudit(content: ContentInput): AEOAuditResult {
  // Run all analyses
  const vagueClaims = detectVagueClaims(content.text);
  const claimEvidence = scoreClaimEvidence(content);
  const answerBlocks = auditAnswerBlocks(content);
  const ambiguity = detectAmbiguity(content.text);

  // Calculate scores with safeguards against NaN
  const claimScore = isNaN(claimEvidence.score) ? 0 : claimEvidence.score;
  const vagueCount = vagueClaims.count || 0;
  const linksCount = content.links?.length || 0;
  
  const trustScore = Math.round(
    (claimScore * 0.5) + 
    (Math.max(0, 100 - vagueCount * 5) * 0.3) +
    (Math.min(100, linksCount * 15) * 0.2)
  ) || 0;

  const hallucinationRisk = Math.min(100, Math.round(
    (ambiguity.score * 0.6) + 
    (vagueCount * 4)
  )) || 0;

  const answerBlockScore = isNaN(answerBlocks.score) ? 0 : answerBlocks.score;
  
  const extractability = Math.round(
    (answerBlockScore * 0.5) +
    (content.hasSchemaMarkup ? 25 : 0) +
    (content.hasFAQ ? 15 : 0) +
    (content.headings?.length ? Math.min(10, content.headings.length * 2) : 0)
  ) || 0;

  const structureScore = Math.round(
    (answerBlocks.optimalBlocks * 15) +
    (content.lists?.length ? Math.min(20, content.lists.length * 5) : 0) +
    (content.headings?.length ? Math.min(30, content.headings.length * 5) : 0) +
    (content.hasSchemaMarkup ? 20 : 0)
  ) || 0;

  const overallScore = Math.round(
    (trustScore * 0.3) +
    ((100 - hallucinationRisk) * 0.25) +
    (extractability * 0.25) +
    (structureScore * 0.2)
  ) || 0;

  // Generate actionable fixes
  const actionableFixes: string[] = [];

  // Vague claims fixes
  if (vagueClaims.count > 0) {
    actionableFixes.push(`Replace ${vagueClaims.count} vague terms with specific data`);
    if (vagueClaims.claims[0]) {
      actionableFixes.push(`Example: "${vagueClaims.claims[0].vagueWord}" → ${vagueClaims.claims[0].suggestion}`);
    }
  }

  // Ambiguity fixes
  if (ambiguity.totalIssues > 5) {
    actionableFixes.push(`Clarify ${ambiguity.totalIssues} ambiguous pronouns by naming the subject`);
  }

  // Claim-evidence fixes
  if (claimEvidence.wellSupportedCount < claimEvidence.totalClaims / 2) {
    actionableFixes.push('Add citations or data to support more claims');
  }

  // Answer block fixes
  if (answerBlocks.optimalBlocks < 3) {
    actionableFixes.push('Create more self-contained answer blocks (90-120 words under H2/H3)');
  }

  // Structure fixes
  if (!content.hasSchemaMarkup) {
    actionableFixes.push('Add JSON-LD schema markup (FAQPage, Article, or HowTo)');
  }

  if (!content.hasFAQ) {
    actionableFixes.push('Add an FAQ section with clear Q&A format');
  }

  if ((content.links?.length || 0) < 3) {
    actionableFixes.push('Add more external links to authoritative sources');
  }

  return {
    trustScore: Math.min(100, Math.max(0, trustScore)),
    hallucinationRisk: Math.min(100, Math.max(0, hallucinationRisk)),
    extractability: Math.min(100, Math.max(0, extractability)),
    structureScore: Math.min(100, Math.max(0, structureScore)),
    overallScore: Math.min(100, Math.max(0, overallScore)),
    actionableFixes,
    details: {
      vagueClaims,
      claimEvidence,
      answerBlocks,
      ambiguity,
      // Additional details for CLI display
      wordCount: content.text.split(/\s+/).filter(w => w.length > 0).length,
      fleschKincaid: calculateFleschKincaid(content.text),
      headingCount: content.headings?.length || 0,
      externalLinks: content.links?.length || 0,
      dataPoints: content.dataPoints?.length || 0,
      schemaTypes: content.schemaTypes || [],
      hasFAQ: content.hasFAQ || false,
      entities: extractNamedEntities(content.text),
      topicCluster: detectTopicCluster(content.text),
      citeableSentence: findMostCiteableSentence(content),
    }
  };
}

/**
 * Calculate Flesch-Kincaid Grade Level
 */
function calculateFleschKincaid(text: string): number {
  const words = text.split(/\s+/).filter(w => w.length > 0);
  if (words.length === 0) return 0;
  
  const sentences = Math.max(text.split(/[.!?]+/).filter(s => s.trim().length > 0).length, 1);
  
  const countSyllables = (word: string): number => {
    word = word.toLowerCase().replace(/[^a-z]/g, '');
    if (word.length <= 3) return 1;
    word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    return (word.match(/[aeiouy]{1,2}/g) || []).length || 1;
  };
  
  const totalSyllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const grade = (0.39 * (words.length / sentences)) + (11.8 * (totalSyllables / words.length)) - 15.59;
  
  return Math.max(0, Math.min(20, grade));
}

/**
 * Extract named entities from text
 */
function extractNamedEntities(text: string): { entity: string; count: number }[] {
  const entityFreq: Record<string, number> = {};
  
  // Proper nouns (capitalized words not at sentence start)
  const properNouns = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
  properNouns.forEach(m => {
    if (m.length > 2 && !['The', 'This', 'That', 'These', 'Those', 'When', 'Where', 'What', 'How', 'Why', 'And', 'But', 'Or'].includes(m)) {
      entityFreq[m] = (entityFreq[m] || 0) + 1;
    }
  });
  
  // Acronyms
  const acronyms = text.match(/\b[A-Z]{2,6}\b/g) || [];
  acronyms.forEach(a => {
    entityFreq[a] = (entityFreq[a] || 0) + 1;
  });
  
  return Object.entries(entityFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([entity, count]) => ({ entity, count }));
}

/**
 * Detect topic cluster from text
 */
function detectTopicCluster(text: string): { cluster: string; score: number; matches: string[]; missing: string[] } | null {
  const TOPIC_CLUSTERS: Record<string, string[]> = {
    'ai-finance': ['roi', 'automation', 'opex', 'capex', 'fintech', 'algorithm', 'machine learning', 'predictive', 'analytics', 'blockchain'],
    'marketing': ['seo', 'conversion', 'engagement', 'brand', 'campaign', 'audience', 'content', 'social media', 'analytics', 'roi'],
    'technology': ['api', 'cloud', 'saas', 'infrastructure', 'scalability', 'security', 'integration', 'platform', 'software', 'data'],
    'healthcare': ['patient', 'clinical', 'diagnosis', 'treatment', 'medical', 'health', 'care', 'provider', 'outcomes', 'research'],
    'ecommerce': ['conversion', 'cart', 'checkout', 'product', 'inventory', 'shipping', 'customer', 'payment', 'marketplace', 'retail']
  };
  
  const textLower = text.toLowerCase();
  let bestMatch: { cluster: string; score: number; matches: string[]; missing: string[] } | null = null;
  
  Object.entries(TOPIC_CLUSTERS).forEach(([clusterName, keywords]) => {
    const matches = keywords.filter(kw => textLower.includes(kw));
    const score = matches.length / keywords.length;
    
    if (score > 0.2 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = {
        cluster: clusterName,
        score,
        matches,
        missing: keywords.filter(kw => !matches.includes(kw)).slice(0, 5)
      };
    }
  });
  
  return bestMatch;
}

/**
 * Find the most citeable sentence
 */
function findMostCiteableSentence(content: ContentInput): { text: string; score: number; rating: 'HIGH' | 'MEDIUM' | 'LOW' } {
  const sentences = content.sentences || content.text.split(/[.!?]+/).filter(s => s.trim().length > 30);
  let bestSentence = { text: '', score: 0 };
  
  sentences.forEach(sentence => {
    let score = 0;
    let s = sentence.trim()
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/(\d)([A-Za-z])/g, '$1 $2')
      .replace(/([A-Za-z])(\d)/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();
    
    // Has data/statistics
    if (/\d+%|\$[\d,]+|\d+\s*(million|billion|users|customers|percent)/i.test(s)) score += 30;
    
    // Has attribution
    if (/according to|research shows?|studies? (show|indicate)|experts? (say|agree)|data suggests?/i.test(s)) score += 25;
    
    // Has proper nouns
    const properNouns = s.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
    score += Math.min(properNouns.length * 5, 20);
    
    // Optimal length
    if (s.length >= 40 && s.length <= 120) score += 15;
    else if (s.length >= 30 && s.length <= 150) score += 8;
    
    // Doesn't start with pronoun
    const firstWord = s.split(/\s+/)[0]?.toLowerCase();
    if (!['it', 'this', 'that', 'they', 'these', 'those'].includes(firstWord)) score += 10;
    
    if (score > bestSentence.score) bestSentence = { text: s, score };
  });
  
  return {
    text: bestSentence.text || 'No highly citeable sentence found.',
    score: bestSentence.score,
    rating: bestSentence.score >= 60 ? 'HIGH' : bestSentence.score >= 30 ? 'MEDIUM' : 'LOW'
  };
}

/**
 * Full AEO audit with robots.txt validation (async)
 */
export async function aeoAuditWithRobots(content: ContentInput, url?: string): Promise<AEOAuditResult> {
  const baseResult = aeoAudit(content);

  if (url) {
    try {
      const robotsTxt = await validateRobotsTxt(url);
      (baseResult.details as any).robotsTxt = robotsTxt;
      
      const robotsScore = robotsTxt.score || 50;
      
      // Adjust scores based on robots.txt
      if (robotsScore < 50) {
        baseResult.extractability = Math.round(baseResult.extractability * 0.8) || 0;
        baseResult.actionableFixes.push('Update robots.txt to allow AI crawlers (GPTBot, ClaudeBot)');
      }
      
      if (!robotsTxt.hasLlmsTxt) {
        baseResult.actionableFixes.push('Add llms.txt file for LLM-specific instructions');
      }

      // Recalculate overall with safeguards
      baseResult.overallScore = Math.round(
        (baseResult.trustScore * 0.25) +
        ((100 - baseResult.hallucinationRisk) * 0.25) +
        (baseResult.extractability * 0.25) +
        (baseResult.structureScore * 0.15) +
        (robotsScore * 0.10)
      ) || 0;
    } catch {
      // URL validation failed, continue without robots.txt data
    }
  }

  return baseResult;
}
