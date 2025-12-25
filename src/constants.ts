import type { PersonaConfig, AnalysisWeights } from './types';

export const PERSONAS: Record<string, PersonaConfig> = {
  'c-suite': {
    name: 'C-Suite Executive',
    fkIdeal: { min: 10, max: 14 },
    sentenceLenIdeal: { min: 18, max: 28 },
    wordCountMin: 800
  },
  'technical': {
    name: 'Technical Professional',
    fkIdeal: { min: 12, max: 16 },
    sentenceLenIdeal: { min: 15, max: 25 },
    wordCountMin: 600
  },
  'consumer': {
    name: 'General Consumer',
    fkIdeal: { min: 6, max: 10 },
    sentenceLenIdeal: { min: 12, max: 20 },
    wordCountMin: 400
  }
};

export const DEFAULT_WEIGHTS: AnalysisWeights = {
  clarity: 0.30,
  attribution: 0.20,
  structure: 0.15,
  hallucination: 0.15,
  citation: 0.10,
  retrievability: 0.10
};

export const TOPIC_CLUSTERS: Record<string, string[]> = {
  'ai-finance': [
    'roi', 'automation', 'opex', 'capex', 'fintech', 'algorithm',
    'machine learning', 'predictive', 'analytics', 'blockchain',
    'compliance', 'risk', 'portfolio', 'trading'
  ],
  'marketing': [
    'seo', 'conversion', 'engagement', 'brand', 'campaign', 'audience',
    'content', 'social media', 'analytics', 'roi', 'funnel', 'leads',
    'ctr', 'impressions'
  ],
  'technology': [
    'api', 'cloud', 'saas', 'infrastructure', 'scalability', 'security',
    'integration', 'platform', 'software', 'data', 'ai', 'ml', 'devops',
    'microservices'
  ],
  'healthcare': [
    'patient', 'clinical', 'diagnosis', 'treatment', 'medical', 'health',
    'care', 'provider', 'outcomes', 'research', 'therapy', 'pharmaceutical',
    'wellness'
  ],
  'ecommerce': [
    'conversion', 'cart', 'checkout', 'product', 'inventory', 'shipping',
    'customer', 'payment', 'marketplace', 'retail', 'fulfillment', 'pricing'
  ]
};

export const PRIORITY_SCHEMAS = [
  { type: 'FAQPage', label: 'FAQ Page', icon: '❓' },
  { type: 'HowTo', label: 'How-To', icon: '📝' },
  { type: 'Article', label: 'Article', icon: '📰' },
  { type: 'NewsArticle', label: 'News Article', icon: '📰' },
  { type: 'BlogPosting', label: 'Blog Post', icon: '✍️' },
  { type: 'Product', label: 'Product', icon: '🛍️' },
  { type: 'Review', label: 'Review', icon: '⭐' },
  { type: 'Recipe', label: 'Recipe', icon: '🍳' }
];

export const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'this',
  'that', 'these', 'those', 'it', 'its', 'as', 'if', 'then', 'than',
  'so', 'such', 'when', 'where', 'which', 'who', 'whom', 'what', 'how',
  'all', 'each', 'every', 'both', 'few', 'more', 'most', 'other', 'some',
  'any', 'no', 'not', 'only', 'own', 'same', 'just', 'also', 'very'
]);
