import type {
  ContentInput,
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
  FAQPair
} from './types';

import {
  PERSONAS,
  DEFAULT_WEIGHTS,
  TOPIC_CLUSTERS,
  PRIORITY_SCHEMAS,
  STOP_WORDS
} from './constants';

export class AEOAnalyzer {
  private persona: PersonaConfig;
  private weights: AnalysisWeights;

  constructor(options: AEOAnalyzerOptions = {}) {
    this.persona = PERSONAS[options.persona || 'consumer'];
    this.weights = { ...DEFAULT_WEIGHTS, ...options.weights };
  }

  setPersona(personaKey: PersonaType): void {
    this.persona = PERSONAS[personaKey] || PERSONAS['consumer'];
  }

  setWeights(weights: Partial<AnalysisWeights>): void {
    this.weights = { ...this.weights, ...weights };
  }

  // Text analysis utilities
  countSyllables(word: string): number {
    word = word.toLowerCase().replace(/[^a-z]/g, '');
    if (word.length <= 3) return 1;
    word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const matches = word.match(/[aeiouy]{1,2}/g);
    return (matches?.length) || 1;
  }

  countSentences(text: string): number {
    return Math.max(text.split(/[.!?]+/).filter(s => s.trim().length > 0).length, 1);
  }

  countWords(text: string): string[] {
    return text.split(/\s+/).filter(w => w.length > 0);
  }

  calculateFleschKincaid(text: string): number {
    const words = this.countWords(text);
    if (words.length === 0) return 0;
    const totalSyllables = words.reduce((sum, word) => sum + this.countSyllables(word), 0);
    const grade = (0.39 * (words.length / this.countSentences(text))) +
                  (11.8 * (totalSyllables / words.length)) - 15.59;
    return Math.max(0, Math.min(20, grade));
  }

  getAverageSentenceLength(text: string): number {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    if (sentences.length === 0) return 0;
    const totalWords = sentences.reduce((sum, s) => sum + this.countWords(s).length, 0);
    return totalWords / sentences.length;
  }

  findTopKeywords(text: string, count: number = 5): KeywordCount[] {
    const freq: Record<string, number> = {};
    const words = text.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
    
    words.forEach(word => {
      if (!STOP_WORDS.has(word)) {
        freq[word] = (freq[word] || 0) + 1;
      }
    });

    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, count)
      .map(([word, count]) => ({ word, count }));
  }

  findRepetitivePhrases(text: string): { phrase: string; count: number }[] {
    const words = text.toLowerCase().match(/\b\w+\b/g) || [];
    const phrases: Record<string, number> = {};
    
    for (let i = 0; i < words.length - 2; i++) {
      const phrase = words.slice(i, i + 3).join(' ');
      phrases[phrase] = (phrases[phrase] || 0) + 1;
    }

    return Object.entries(phrases)
      .filter(([_, count]) => count >= 3)
      .map(([phrase, count]) => ({ phrase, count }));
  }

  // Retrievability Score
  calculateRetrievability(content: ContentInput): RetrievabilityResult {
    const initialText = content.initialHtmlText || '';
    const fullText = content.text || '';

    const fullFirst100 = fullText.split(/\s+/).slice(0, 100).join(' ').toLowerCase();
    const initialLower = initialText.toLowerCase();

    const initialWords = new Set(initialLower.split(/\s+/).filter(w => w.length > 3));
    const fullWords = fullFirst100.split(/\s+/).filter(w => w.length > 3);

    let matchCount = 0;
    fullWords.forEach(w => {
      if (initialWords.has(w)) matchCount++;
    });

    const overlapPercent = fullWords.length > 0 
      ? Math.round((matchCount / fullWords.length) * 100) 
      : 0;

    let status: 'good' | 'warning' | 'bad' = 'good';
    let warning: string | null = null;

    if (overlapPercent < 50) {
      status = 'bad';
      warning = 'Core content may require JavaScript to render. Crawlers might miss your text.';
    } else if (overlapPercent < 75) {
      status = 'warning';
      warning = 'Some content may be dynamically loaded. Consider server-side rendering.';
    }

    return {
      score: overlapPercent,
      status,
      warning,
      initialWordCount: initialWords.size
    };
  }

  // Schema Validator
  validateSchema(content: ContentInput): SchemaValidationResult {
    const detectedTypes = content.schemaTypes || [];
    
    const schemas = PRIORITY_SCHEMAS.map(schema => ({
      ...schema,
      detected: detectedTypes.some(t =>
        t.toLowerCase() === schema.type.toLowerCase() ||
        t.toLowerCase().includes(schema.type.toLowerCase())
      )
    }));

    const detectedCount = schemas.filter(r => r.detected).length;
    const hasPrioritySchema = detectedCount > 0;

    const hasFAQContent = content.hasFAQ || false;
    const hasFAQSchema = detectedTypes.some(t => t.toLowerCase().includes('faqpage'));
    const faqPairs = content.faqPairs || [];

    const hasHowToSchema = detectedTypes.some(t => t.toLowerCase().includes('howto'));
    const hasHowToContent = content.headings?.some(h => 
      /how\s+to|step\s*\d|steps?\s+to/i.test(h.text)
    ) || content.headingParagraphPairs?.some(p => 
      /^(?:step\s*)?\d+[\.\:\)]/i.test(p.heading)
    ) || false;

    let generatedFAQSchema: string | null = null;
    let generatedHowToSchema: string | null = null;

    if (hasFAQContent && !hasFAQSchema && faqPairs.length > 0) {
      generatedFAQSchema = this.generateFAQSchema(faqPairs);
    }

    if (hasHowToContent && !hasHowToSchema) {
      generatedHowToSchema = this.generateHowToSchema(content);
    }

    return {
      schemas,
      detectedCount,
      hasPrioritySchema,
      allDetectedTypes: detectedTypes,
      score: hasPrioritySchema ? Math.min(100, detectedCount * 25 + 25) : 0,
      hasFAQContent,
      hasFAQSchema,
      faqPairs,
      generatedFAQSchema,
      hasHowToContent,
      hasHowToSchema,
      generatedHowToSchema
    };
  }

  generateFAQSchema(faqPairs: FAQPair[]): string | null {
    if (!faqPairs || faqPairs.length === 0) return null;

    const schema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": faqPairs.slice(0, 10).map(pair => ({
        "@type": "Question",
        "name": pair.question,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": pair.answer
        }
      }))
    };

    return JSON.stringify(schema, null, 2);
  }

  generateHowToSchema(content: ContentInput): string | null {
    const steps: { position: number; name: string; text: string }[] = [];
    const pairs = content.headingParagraphPairs || [];

    pairs.forEach(pair => {
      const stepMatch = pair.heading.match(/^(?:step\s*)?(\d+)[\.\:\)]\s*(.+)/i);
      if (stepMatch) {
        steps.push({
          position: parseInt(stepMatch[1]),
          name: stepMatch[2].trim(),
          text: pair.content
        });
      }
    });

    const howToHeading = content.headings?.find(h => /how\s+to/i.test(h.text));

    if (steps.length < 2) return null;

    steps.sort((a, b) => a.position - b.position);

    const schema = {
      "@context": "https://schema.org",
      "@type": "HowTo",
      "name": howToHeading?.text || content.title || "How-To Guide",
      "step": steps.map(step => ({
        "@type": "HowToStep",
        "position": step.position,
        "name": step.name,
        "text": step.text
      }))
    };

    return JSON.stringify(schema, null, 2);
  }

  // Self-Contained Chunking Auditor
  analyzeChunks(content: ContentInput): ChunksResult {
    const pairs = content.headingParagraphPairs || [];

    const goodChunks = pairs.filter(p => {
      const hasAnswer = p.wordCount >= 40 && p.wordCount <= 200;
      const firstWord = p.content.split(/\s+/)[0]?.toLowerCase() || '';
      const startsWell = !['it', 'this', 'that', 'they', 'these', 'those'].includes(firstWord);
      return hasAnswer && startsWell;
    });

    const questionChunks = goodChunks.filter(c => c.isQuestion).length;

    return {
      totalPairs: pairs.length,
      goodChunks,
      questionChunks,
      score: pairs.length > 0 ? Math.round((goodChunks.length / Math.max(pairs.length, 5)) * 100) : 0
    };
  }

  // Referential Ambiguity Detection
  detectReferentialAmbiguity(text: string): AmbiguityIssue[] {
    const pronouns = ['it', 'they', 'them', 'this', 'that', 'she', 'he', 'these', 'those', 'which', 'who'];
    const words = text.split(/\s+/);
    const issues: AmbiguityIssue[] = [];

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
    return issues;
  }

  calculateAmbiguityScore(text: string): AmbiguityResult {
    const issues = this.detectReferentialAmbiguity(text);
    const wordCount = this.countWords(text).length;
    const riskPercent = Math.min(100, issues.length * 5);

    return {
      score: riskPercent,
      issues: issues.slice(0, 10),
      totalIssues: issues.length,
      density: wordCount > 0 ? (issues.length / wordCount * 100).toFixed(2) : '0'
    };
  }

  findMostCiteableSentence(content: ContentInput): CiteableSentenceResult {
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

      if (/\d+%|\$[\d,]+|\d+\s*(million|billion|users|customers|percent)/i.test(s)) score += 30;
      if (/according to|research shows?|studies? (show|indicate)|experts? (say|agree)|data suggests?/i.test(s)) score += 25;
      
      const properNouns = s.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
      score += Math.min(properNouns.length * 5, 20);
      
      if (s.length >= 40 && s.length <= 120) score += 15;
      else if (s.length >= 30 && s.length <= 150) score += 8;
      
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

  detectDataGaps(sentences: string[], dataPoints: string[], links: { text: string }[]): DataGap[] {
    const claimPatterns = [
      /\b(?:most|many|few|all|none|majority|minority)\s+(?:of\s+)?(?:people|users|companies|businesses|experts)/i,
      /\b(?:significantly|dramatically|substantially|greatly)\s+(?:increased|decreased|improved|reduced)/i,
      /\b(?:studies|research|data|evidence|reports?)\s+(?:show|suggest|indicate|prove|demonstrate)/i,
      /\b(?:always|never|every|no one|everyone)\b/i,
      /\b(?:best|worst|most|least|fastest|slowest|largest|smallest)\b/i
    ];

    const gaps: DataGap[] = [];
    
    sentences.forEach((sentence, idx) => {
      claimPatterns.forEach(pattern => {
        if (pattern.test(sentence)) {
          const nearbyText = sentences.slice(Math.max(0, idx - 1), idx + 2).join(' ');
          const hasData = dataPoints.some(dp => nearbyText.includes(dp));
          const hasLink = links.some(link => nearbyText.includes(link.text));
          
          if (!hasData && !hasLink) {
            gaps.push({
              sentence: sentence.substring(0, 120),
              claim: sentence.match(pattern)?.[0] || 'claim'
            });
          }
        }
      });
    });

    return gaps.slice(0, 5);
  }

  extractNamedEntities(text: string): EntityCount[] {
    const entityFreq: Record<string, number> = {};
    const excludeWords = ['The', 'This', 'That', 'These', 'Those', 'When', 'Where', 'What', 'How', 'Why'];

    const properNouns = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
    properNouns.forEach(match => {
      if (match.length > 2 && !excludeWords.includes(match)) {
        entityFreq[match] = (entityFreq[match] || 0) + 1;
      }
    });

    const acronyms = text.match(/\b[A-Z]{2,6}\b/g) || [];
    acronyms.forEach(a => {
      entityFreq[a] = (entityFreq[a] || 0) + 1;
    });

    return Object.entries(entityFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([entity, count]) => ({ entity, count }));
  }

  detectTopicCluster(text: string, entities: EntityCount[]): TopicClusterMatch | null {
    const textLower = text.toLowerCase();
    const entityWords = entities.map(e => e.entity.toLowerCase());
    let bestMatch: TopicClusterMatch = { cluster: '', score: 0, matches: [], missing: [] };

    Object.entries(TOPIC_CLUSTERS).forEach(([clusterName, keywords]) => {
      const matches = keywords.filter(kw => 
        textLower.includes(kw) || entityWords.some(e => e.includes(kw))
      );
      const score = matches.length / keywords.length;
      
      if (score > bestMatch.score) {
        bestMatch = {
          cluster: clusterName,
          score,
          matches,
          missing: keywords.filter(kw => !matches.includes(kw)).slice(0, 5)
        };
      }
    });

    return bestMatch.score > 0.2 ? bestMatch : null;
  }

  generateMockSummary(content: ContentInput): MockSummaryResult {
    const { headings, paragraphs, title } = content;
    let summary = '';
    let confidence = 100;
    const warnings: string[] = [];

    const mainHeading = headings?.find(h => h.level === 1)?.text || title || '';
    const introPara = paragraphs?.find(p => p.text.length > 100)?.text || '';
    const keyPoints = headings?.filter(h => h.level === 2).slice(0, 3).map(h => h.text) || [];

    if (!mainHeading) {
      confidence -= 30;
      warnings.push('No clear main topic identified');
    }
    if (introPara.length < 50) {
      confidence -= 25;
      warnings.push('Weak introduction');
    }
    if (keyPoints.length < 2) {
      confidence -= 20;
      warnings.push('Insufficient structure');
    }

    if (mainHeading) summary += mainHeading + '. ';
    if (introPara) summary += introPara.split('.')[0] + '. ';
    if (keyPoints.length > 0) summary += 'Key topics: ' + keyPoints.join(', ') + '.';

    return {
      summary: summary.substring(0, 300) || 'Unable to generate summary.',
      confidence: Math.max(0, confidence),
      warnings,
      canSummarize: confidence >= 50
    };
  }

  calculateCitationReadiness(content: ContentInput): CitationResult {
    const { citations = [], quotes = [], dataPoints = [], links = [] } = content;
    let score = 0;
    const recommendations: string[] = [];

    const details = {
      expertQuotes: citations.length + Math.min(quotes.length, 5),
      dataPoints: dataPoints.length,
      citations: citations.length,
      sourceLinks: links.length
    };

    if (details.expertQuotes >= 3) score += 30;
    else if (details.expertQuotes >= 1) score += 15;
    else recommendations.push('Add expert quotes');

    if (details.dataPoints >= 5) score += 30;
    else if (details.dataPoints >= 2) score += 15;
    else recommendations.push('Include more data points');

    if (details.sourceLinks >= 3) score += 25;
    else if (details.sourceLinks >= 1) score += 12;
    else recommendations.push('Add authoritative links');

    if (citations.length >= 2) score += 15;
    else if (citations.length >= 1) score += 8;
    else recommendations.push('Use <cite> tags');

    return {
      score: Math.min(100, score),
      details,
      recommendations
    };
  }

  calculateHallucinationRisk(content: ContentInput): HallucinationResult {
    const sentences = content.sentences || content.text.split(/[.!?]+/).filter(s => s.length > 10);
    const ambiguity = this.calculateAmbiguityScore(content.text);
    const dataGaps = this.detectDataGaps(sentences, content.dataPoints || [], content.links || []);
    
    let score = 100;
    const recommendations: string[] = [];

    if (ambiguity.totalIssues > 10) {
      score -= 35;
      recommendations.push(`${ambiguity.totalIssues} ambiguous pronouns found.`);
    } else if (ambiguity.totalIssues > 5) {
      score -= 20;
      recommendations.push('Several pronouns lack clear antecedents.');
    } else if (ambiguity.totalIssues > 0) {
      score -= 10;
    }

    if (dataGaps.length > 3) {
      score -= 30;
      recommendations.push(`${dataGaps.length} claims lack supporting data.`);
    } else if (dataGaps.length > 0) {
      score -= 15;
      recommendations.push('Some claims need evidence.');
    }

    return {
      score: Math.max(0, score),
      ambiguity,
      dataGaps,
      recommendations
    };
  }

  calculateClarityScore(content: ContentInput): ClarityResult {
    const text = content.text;
    const p = this.persona;
    let score = 100;
    const recommendations: string[] = [];

    const fkGrade = this.calculateFleschKincaid(text);
    const avgLen = this.getAverageSentenceLength(text);
    const repetitive = this.findRepetitivePhrases(text);
    const wordCount = this.countWords(text).length;
    const topKeywords = this.findTopKeywords(text);

    if (fkGrade > p.fkIdeal.max + 4) {
      score -= 30;
      recommendations.push(`FK grade too high for ${p.name}.`);
    } else if (fkGrade > p.fkIdeal.max) {
      score -= 15;
    }

    if (avgLen > p.sentenceLenIdeal.max + 10) {
      score -= 20;
      recommendations.push('Sentences too long.');
    }

    if (repetitive.length > 5) {
      score -= 15;
      recommendations.push(`${repetitive.length} repetitive phrases.`);
    }

    if (wordCount < p.wordCountMin) {
      score -= 20;
      recommendations.push(`Content thin (${wordCount} words).`);
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      details: {
        fleschKincaid: fkGrade.toFixed(1),
        avgSentenceLength: avgLen.toFixed(1),
        repetitivePhrases: repetitive.length,
        wordCount,
        topKeywords
      },
      recommendations
    };
  }

  calculateAttributionScore(content: ContentInput): AttributionResult {
    const links = content.links || [];
    let score = 100;
    const recommendations: string[] = [];

    if (links.length === 0) {
      score -= 40;
      recommendations.push('No external links.');
    } else if (links.length < 3) {
      score -= 20;
    }

    const credPatterns = [/studies?\s+show/gi, /research\s+indicates?/gi, /experts?\s+agree/gi, /according\s+to/gi];
    let credCount = 0;
    credPatterns.forEach(p => {
      credCount += (content.text.match(p) || []).length;
    });

    if (credCount === 0) {
      score -= 30;
      recommendations.push('Add credibility phrases.');
    }

    const hasDateInfo = !!(content.lastModified || content.datePublished);
    if (!hasDateInfo) {
      score -= 20;
      recommendations.push('No publication date.');
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      details: {
        externalLinks: links.length,
        credibilityIndicators: credCount,
        hasDateInfo
      },
      recommendations
    };
  }

  calculateStructureScore(content: ContentInput): StructureResult {
    const headings = content.headings || [];
    const lists = content.lists || [];
    const hasFAQ = content.hasFAQ || false;
    const hasSchemaMarkup = content.hasSchemaMarkup || false;

    let score = 100;
    const recommendations: string[] = [];

    if (headings.length === 0) {
      score -= 30;
      recommendations.push('Add headings.');
    } else if (headings.length < 3) {
      score -= 15;
    }

    if (lists.length === 0) {
      score -= 20;
      recommendations.push('Add lists.');
    }

    if (!hasFAQ) {
      score -= 15;
      recommendations.push('Add FAQ section.');
    }

    if (!hasSchemaMarkup) {
      score -= 25;
      recommendations.push('Add schema markup.');
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      details: {
        headingCount: headings.length,
        listCount: lists.length,
        hasFAQ,
        hasSchemaMarkup
      },
      recommendations
    };
  }

  analyze(content: ContentInput): AEOAnalysisResult {
    const clarity = this.calculateClarityScore(content);
    const attribution = this.calculateAttributionScore(content);
    const structure = this.calculateStructureScore(content);
    const hallucination = this.calculateHallucinationRisk(content);
    const citation = this.calculateCitationReadiness(content);
    const retrievability = this.calculateRetrievability(content);
    const schemaValidation = this.validateSchema(content);
    const chunks = this.analyzeChunks(content);
    const entities = this.extractNamedEntities(content.text);
    const topicCluster = this.detectTopicCluster(content.text, entities);
    const mockSummary = this.generateMockSummary(content);
    const citeableSentence = this.findMostCiteableSentence(content);

    const overallScore = Math.round(
      (clarity.score * this.weights.clarity) +
      (attribution.score * this.weights.attribution) +
      (structure.score * this.weights.structure) +
      (hallucination.score * this.weights.hallucination) +
      (citation.score * this.weights.citation) +
      (retrievability.score * this.weights.retrievability)
    );

    const allRecommendations = [
      ...clarity.recommendations,
      ...attribution.recommendations,
      ...structure.recommendations,
      ...hallucination.recommendations,
      ...citation.recommendations
    ];

    return {
      overall: overallScore,
      clarity,
      attribution,
      structure,
      hallucination,
      citation,
      retrievability,
      schemaValidation,
      chunks,
      entities,
      topicCluster,
      mockSummary,
      citeableSentence,
      allRecommendations
    };
  }
}
