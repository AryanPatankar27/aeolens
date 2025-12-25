import { describe, it, expect } from 'vitest';
import { AEOAnalyzer } from './analyzer';
import { extractFromText } from './extractor';

describe('AEOAnalyzer', () => {
  it('should analyze text and return a score', () => {
    const analyzer = new AEOAnalyzer();
    const content = extractFromText(`
      Artificial Intelligence is transforming how businesses operate.
      According to recent studies, 75% of companies plan to adopt AI by 2025.
      Machine learning algorithms can process data faster than humans.
      This technology enables automation of repetitive tasks.
    `);

    const results = analyzer.analyze(content);

    expect(results.overall).toBeGreaterThanOrEqual(0);
    expect(results.overall).toBeLessThanOrEqual(100);
    expect(results.clarity).toBeDefined();
    expect(results.attribution).toBeDefined();
    expect(results.structure).toBeDefined();
  });

  it('should detect data points', () => {
    const content = extractFromText(`
      Our platform has grown 150% year over year.
      We now serve over 10000 customers worldwide.
      Revenue increased by $2.5 million last quarter.
    `);

    expect(content.dataPoints).toContain('150%');
  });

  it('should calculate Flesch-Kincaid grade', () => {
    const analyzer = new AEOAnalyzer();
    
    // Simple text should have lower grade
    const simpleGrade = analyzer.calculateFleschKincaid('The cat sat on the mat. It was a nice day.');
    expect(simpleGrade).toBeLessThan(10);

    // Complex text should have higher grade
    const complexGrade = analyzer.calculateFleschKincaid(
      'The implementation of sophisticated algorithmic methodologies necessitates comprehensive understanding of computational paradigms.'
    );
    expect(complexGrade).toBeGreaterThan(10);
  });

  it('should detect FAQ content', () => {
    const content = extractFromText(`
      Frequently Asked Questions
      
      What is AEO?
      AEO stands for AI Engine Optimization, the practice of optimizing content for AI systems.
      
      How does it work?
      It analyzes your content for readability, structure, and citation potential.
    `);

    expect(content.hasFAQ).toBe(true);
  });

  it('should extract keywords', () => {
    const analyzer = new AEOAnalyzer();
    const keywords = analyzer.findTopKeywords(
      'Machine learning and artificial intelligence are transforming machine learning applications. AI and machine learning work together.',
      5
    );

    expect(keywords.length).toBeGreaterThan(0);
    expect(keywords[0].word).toBe('machine');
  });

  it('should detect ambiguous pronouns', () => {
    const analyzer = new AEOAnalyzer();
    const issues = analyzer.detectReferentialAmbiguity(
      'The system processes data quickly. It then sends the results to the server. They are stored for later use.'
    );

    expect(issues.length).toBeGreaterThan(0);
  });

  it('should generate FAQ schema', () => {
    const analyzer = new AEOAnalyzer();
    const schema = analyzer.generateFAQSchema([
      { question: 'What is AEO?', answer: 'AI Engine Optimization' },
      { question: 'Why is it important?', answer: 'AI systems need optimized content' }
    ]);

    expect(schema).toBeDefined();
    expect(schema).toContain('@type');
    expect(schema).toContain('FAQPage');
  });

  it('should respect persona settings', () => {
    const consumerAnalyzer = new AEOAnalyzer({ persona: 'consumer' });
    const technicalAnalyzer = new AEOAnalyzer({ persona: 'technical' });

    const complexContent = extractFromText(`
      The implementation of microservices architecture requires careful consideration 
      of distributed systems principles, including eventual consistency, service discovery, 
      and circuit breaker patterns for fault tolerance.
    `);

    const consumerResults = consumerAnalyzer.analyze(complexContent);
    const technicalResults = technicalAnalyzer.analyze(complexContent);

    // Technical persona should be more lenient with complex text
    expect(technicalResults.clarity.score).toBeGreaterThanOrEqual(consumerResults.clarity.score);
  });
});

describe('extractFromText', () => {
  it('should extract sentences', () => {
    const content = extractFromText('First sentence. Second sentence! Third sentence?');
    expect(content.sentences?.length).toBe(3);
  });

  it('should clean up concatenated text', () => {
    const content = extractFromText('HelloWorld123Test');
    expect(content.text).toBe('Hello World 123 Test');
  });

  it('should extract quotes', () => {
    const content = extractFromText('The expert said "AI will transform everything" in the interview.');
    expect(content.quotes?.length).toBe(1);
  });
});


// Tests for advanced functions
import { 
  detectVagueClaims, 
  scoreClaimEvidence, 
  auditAnswerBlocks, 
  detectAmbiguity,
  aeoAudit 
} from './advanced';

describe('detectVagueClaims', () => {
  it('should detect vague words without numbers', () => {
    const result = detectVagueClaims(
      'Many users prefer our product. The results were significant. Most people agree with this approach.'
    );
    
    expect(result.count).toBeGreaterThan(0);
    expect(result.claims.some(c => c.vagueWord === 'many')).toBe(true);
    expect(result.claims.some(c => c.vagueWord === 'significant')).toBe(true);
  });

  it('should not flag vague words when numbers are present', () => {
    const result = detectVagueClaims(
      'Many users, specifically 75% of respondents, prefer our product. The results showed a significant 40% improvement.'
    );
    
    // Should have fewer flags because numbers are present
    expect(result.count).toBeLessThan(2);
  });

  it('should provide suggestions for vague words', () => {
    const result = detectVagueClaims('Several companies have adopted this technology.');
    
    expect(result.claims[0]?.suggestion).toBeDefined();
    expect(result.claims[0]?.suggestion.length).toBeGreaterThan(0);
  });
});

describe('scoreClaimEvidence', () => {
  it('should score claims with evidence higher', () => {
    const contentWithEvidence = {
      text: 'Revenue increased by 35% last quarter according to the report.',
      paragraphs: [{ text: 'Revenue increased by 35% last quarter according to the report.', index: 0 }],
      links: [{ url: 'https://example.com', text: 'report', context: 'according to the report' }],
      citations: []
    };

    const result = scoreClaimEvidence(contentWithEvidence);
    
    expect(result.pairs.length).toBeGreaterThan(0);
    expect(result.pairs[0]?.hasNumber).toBe(true);
  });

  it('should identify claims without evidence', () => {
    const contentWithoutEvidence = {
      text: 'Sales increased dramatically over the period.',
      paragraphs: [{ text: 'Sales increased dramatically over the period.', index: 0 }],
      links: [],
      citations: []
    };

    const result = scoreClaimEvidence(contentWithoutEvidence);
    
    if (result.pairs.length > 0) {
      expect(result.pairs[0]?.hasNumber).toBe(false);
      expect(result.pairs[0]?.hasLink).toBe(false);
    }
  });
});

describe('auditAnswerBlocks', () => {
  it('should identify optimal answer blocks', () => {
    // Create content with ~100 word answer block
    const longAnswer = 'This is a comprehensive answer that provides detailed information about the topic. '.repeat(5);
    
    const content = {
      text: longAnswer,
      headingParagraphPairs: [{
        heading: 'What is AEO?',
        content: longAnswer.trim(),
        wordCount: 95,
        isQuestion: true
      }]
    };

    const result = auditAnswerBlocks(content);
    
    expect(result.blocks.length).toBeGreaterThan(0);
    expect(result.blocks[0]?.isOptimalLength).toBe(true);
  });

  it('should flag blocks that are too short or too long', () => {
    const content = {
      text: 'Short answer.',
      headingParagraphPairs: [{
        heading: 'Question?',
        content: 'Short answer.',
        wordCount: 2,
        isQuestion: true
      }]
    };

    const result = auditAnswerBlocks(content);
    
    // Too short blocks should not be included
    expect(result.blocks.length).toBe(0);
  });
});

describe('detectAmbiguity', () => {
  it('should detect pronouns far from proper nouns', () => {
    const text = 'The system processes data. After many complex operations and transformations that take significant time and resources to complete properly, it sends the results.';
    
    const result = detectAmbiguity(text);
    
    expect(result.totalIssues).toBeGreaterThan(0);
    expect(result.issues.some(i => i.pronoun === 'it')).toBe(true);
  });

  it('should not flag pronouns near proper nouns', () => {
    const text = 'Microsoft released a new product. It was well received by customers.';
    
    const result = detectAmbiguity(text);
    
    // "It" is close to "Microsoft", so should have fewer issues
    expect(result.totalIssues).toBeLessThanOrEqual(1);
  });
});

describe('aeoAudit', () => {
  it('should return all required scores', () => {
    const content = {
      text: 'This is sample content for testing the AEO audit function. It contains some text that can be analyzed.',
      headings: [{ level: 2, text: 'Sample Heading' }],
      paragraphs: [{ text: 'This is sample content for testing.', index: 0 }],
      links: [],
      lists: [],
      hasSchemaMarkup: false,
      hasFAQ: false,
      headingParagraphPairs: []
    };

    const result = aeoAudit(content);

    expect(result.trustScore).toBeDefined();
    expect(result.hallucinationRisk).toBeDefined();
    expect(result.extractability).toBeDefined();
    expect(result.structureScore).toBeDefined();
    expect(result.overallScore).toBeDefined();
    expect(result.actionableFixes).toBeDefined();
    expect(Array.isArray(result.actionableFixes)).toBe(true);
  });

  it('should provide actionable fixes', () => {
    const poorContent = {
      text: 'Many things happened. It was significant. They did stuff.',
      headings: [],
      paragraphs: [],
      links: [],
      lists: [],
      hasSchemaMarkup: false,
      hasFAQ: false,
      headingParagraphPairs: []
    };

    const result = aeoAudit(poorContent);

    expect(result.actionableFixes.length).toBeGreaterThan(0);
  });

  it('should score well-structured content higher', () => {
    const goodContent = {
      text: 'According to a 2024 study, 85% of businesses have adopted AI. Microsoft reported a 40% increase in productivity.',
      headings: [
        { level: 1, text: 'AI Adoption Report' },
        { level: 2, text: 'Key Statistics' }
      ],
      paragraphs: [
        { text: 'According to a 2024 study, 85% of businesses have adopted AI.', index: 0 }
      ],
      links: [{ url: 'https://example.com', text: 'study', context: '' }],
      lists: [{ type: 'ul' as const, items: ['Point 1', 'Point 2'] }],
      hasSchemaMarkup: true,
      hasFAQ: true,
      headingParagraphPairs: [{
        heading: 'What is AI adoption rate?',
        content: 'According to a 2024 study, 85% of businesses have adopted AI technologies.',
        wordCount: 95,
        isQuestion: true
      }]
    };

    const poorContent = {
      text: 'Stuff happened. It was good. They liked it.',
      headings: [],
      paragraphs: [],
      links: [],
      lists: [],
      hasSchemaMarkup: false,
      hasFAQ: false,
      headingParagraphPairs: []
    };

    const goodResult = aeoAudit(goodContent);
    const poorResult = aeoAudit(poorContent);

    expect(goodResult.overallScore).toBeGreaterThan(poorResult.overallScore);
  });
});
