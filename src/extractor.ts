import type { ContentInput, Heading, Paragraph, List, Link, Citation, FAQPair, HeadingParagraphPair } from './types';

/**
 * Extract content from HTML string for AEO analysis
 * Works in both Node.js (with jsdom) and browser environments
 */
export function extractFromHTML(html: string, options: { url?: string } = {}): ContentInput {
  // Check if we're in a browser or Node.js environment
  let doc: Document;
  
  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    // Browser environment
    const parser = new DOMParser();
    doc = parser.parseFromString(html, 'text/html');
  } else {
    // Node.js environment - user needs to provide parsed document or use jsdom
    throw new Error(
      'extractFromHTML requires a browser environment or jsdom. ' +
      'In Node.js, use extractFromDocument() with a jsdom document, or use extractFromText() for plain text.'
    );
  }

  return extractFromDocument(doc, options);
}

/**
 * Extract content from a Document object (works with jsdom in Node.js)
 */
export function extractFromDocument(doc: Document, options: { url?: string } = {}): ContentInput {
  const EXCLUDE_SELECTORS = [
    'nav', 'header', 'footer', 'aside', 'script', 'style', 'noscript',
    'iframe', 'form', '[role="navigation"]', '[role="banner"]',
    '[role="contentinfo"]', '.nav', '.navbar', '.header', '.footer',
    '.sidebar', '.menu', '.advertisement', '.ad', '.ads', '.social-share',
    '.comments', '.comment-section', '#comments', '.related-posts'
  ];

  const CONTENT_SELECTORS = [
    'article', '[role="main"]', 'main', '.post-content', '.article-content',
    '.entry-content', '.content', '#content', '.post', '.article'
  ];

  const result: ContentInput = {
    text: '',
    title: doc.title,
    headings: [],
    paragraphs: [],
    lists: [],
    links: [],
    sentences: [],
    citations: [],
    quotes: [],
    dataPoints: [],
    hasSchemaMarkup: false,
    schemaTypes: [],
    hasFAQ: false,
    faqPairs: [],
    lastModified: null,
    datePublished: null,
    initialHtmlText: '',
    headingParagraphPairs: []
  };

  // Get initial HTML text (first 100 words)
  const tempDiv = doc.createElement('div');
  tempDiv.innerHTML = doc.documentElement.innerHTML;
  tempDiv.querySelectorAll('script, style, noscript').forEach(el => el.remove());
  result.initialHtmlText = tempDiv.textContent?.replace(/\s+/g, ' ').trim().split(/\s+/).slice(0, 100).join(' ') || '';

  // Extract schema types from JSON-LD
  doc.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
    result.hasSchemaMarkup = true;
    try {
      const data = JSON.parse(script.textContent || '');
      extractSchemaTypes(data, result.schemaTypes!);
    } catch (e) {
      // Invalid JSON-LD, skip
    }
  });

  // Date metadata
  const lastModifiedMeta = doc.querySelector('meta[property="article:modified_time"], meta[name="last-modified"]');
  if (lastModifiedMeta) result.lastModified = lastModifiedMeta.getAttribute('content');

  const publishedMeta = doc.querySelector('meta[property="article:published_time"], meta[name="date"]');
  if (publishedMeta) result.datePublished = publishedMeta.getAttribute('content');

  // Find main content
  let mainContent: Element | null = null;
  for (const selector of CONTENT_SELECTORS) {
    mainContent = doc.querySelector(selector);
    if (mainContent) break;
  }
  if (!mainContent) mainContent = doc.body;

  const contentClone = mainContent.cloneNode(true) as Element;
  EXCLUDE_SELECTORS.forEach(selector => {
    contentClone.querySelectorAll(selector).forEach(el => el.remove());
  });

  // Extract heading-paragraph pairs for chunks
  const allElements = contentClone.querySelectorAll('h1, h2, h3, h4, h5, h6, p');
  let currentHeading: string | null = null;
  let currentChunk = { heading: '', content: '', wordCount: 0 };

  allElements.forEach(el => {
    if (/^H[1-6]$/.test(el.tagName)) {
      if (currentChunk.heading && currentChunk.wordCount >= 30 && currentChunk.wordCount <= 200) {
        result.headingParagraphPairs!.push({
          heading: currentChunk.heading,
          content: currentChunk.content.trim(),
          wordCount: currentChunk.wordCount,
          isQuestion: /\?|^(what|how|why|when|where|who|which|can|do|does|is|are|will|should)\b/i.test(currentChunk.heading)
        });
      }
      currentHeading = el.textContent?.trim() || '';
      currentChunk = { heading: currentHeading, content: '', wordCount: 0 };
    } else if (el.tagName === 'P' && currentHeading) {
      const text = el.textContent?.trim() || '';
      if (text.length > 20) {
        currentChunk.content += (currentChunk.content ? ' ' : '') + text;
        currentChunk.wordCount = currentChunk.content.split(/\s+/).length;
      }
    }
  });

  // Don't forget the last chunk
  if (currentChunk.heading && currentChunk.wordCount >= 30 && currentChunk.wordCount <= 200) {
    result.headingParagraphPairs!.push({
      heading: currentChunk.heading,
      content: currentChunk.content.trim(),
      wordCount: currentChunk.wordCount,
      isQuestion: /\?|^(what|how|why|when|where|who|which|can|do|does|is|are|will|should)\b/i.test(currentChunk.heading)
    });
  }

  // Extract headings
  contentClone.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(h => {
    const text = h.textContent?.trim();
    if (text) {
      result.headings!.push({ level: parseInt(h.tagName[1]), text });
    }
  });

  // Extract paragraphs
  contentClone.querySelectorAll('p').forEach((p, idx) => {
    const text = p.textContent?.trim();
    if (text && text.length > 20) {
      result.paragraphs!.push({ text, index: idx });
    }
  });

  // Extract lists
  contentClone.querySelectorAll('ul, ol').forEach(list => {
    const items = Array.from(list.querySelectorAll('li'))
      .map(li => li.textContent?.trim() || '')
      .filter(text => text.length > 0);
    if (items.length > 0) {
      result.lists!.push({ type: list.tagName.toLowerCase() as 'ul' | 'ol', items });
    }
  });

  // Extract external links
  const currentHost = options.url ? new URL(options.url).hostname : '';
  contentClone.querySelectorAll('a[href]').forEach(link => {
    try {
      const href = link.getAttribute('href') || '';
      if (href.startsWith('http')) {
        const url = new URL(href);
        if (!currentHost || url.hostname !== currentHost) {
          const parent = link.closest('p, li, div');
          result.links!.push({
            url: href,
            text: link.textContent?.trim() || '',
            context: parent?.textContent?.trim().substring(0, 200) || ''
          });
        }
      }
    } catch (e) {
      // Invalid URL, skip
    }
  });

  // Extract citations
  contentClone.querySelectorAll('cite, blockquote').forEach(el => {
    const text = el.textContent?.trim();
    if (text) {
      result.citations!.push({ type: el.tagName.toLowerCase(), text: text.substring(0, 300) });
    }
  });

  // Get full text
  const fullText = (contentClone as HTMLElement).innerText || contentClone.textContent || '';

  // Extract quoted text
  const quoteMatches = fullText.match(/[""]([^""]+)[""]/g) || [];
  quoteMatches.forEach(quote => {
    if (quote.length > 20 && quote.length < 500) {
      result.quotes!.push(quote.replace(/[""]/g, ''));
    }
  });

  // Extract data points
  const dataPatterns = [
    /(\d+(?:\.\d+)?%)/g,
    /\$[\d,]+(?:\.\d{2})?(?:\s*(?:million|billion|trillion))?/gi,
    /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:users|customers|people|companies|percent|%)/gi
  ];

  dataPatterns.forEach(pattern => {
    const matches = fullText.match(pattern) || [];
    matches.forEach(match => {
      if (!result.dataPoints!.includes(match)) {
        result.dataPoints!.push(match);
      }
    });
  });

  // Check for FAQ patterns
  const faqPatterns = [
    /\bfaq\b/i,
    /frequently\s+asked\s+questions?/i,
    /questions?\s+and\s+answers?/i,
    /\bq\s*&\s*a\b/i,
    /common\s+questions?/i
  ];
  result.hasFAQ = faqPatterns.some(pattern => pattern.test(fullText.toLowerCase()));

  // Also check headings for FAQ-like content
  if (!result.hasFAQ) {
    result.hasFAQ = result.headings!.some(h =>
      /faq|frequently|questions|q\s*&\s*a/i.test(h.text)
    );
  }

  // Extract FAQ pairs
  result.faqPairs = [];

  // From question headings
  result.headingParagraphPairs!.filter(pair =>
    pair.isQuestion && pair.content.length > 30
  ).forEach(pair => {
    result.faqPairs!.push({
      question: pair.heading.replace(/^\d+[\.\)]\s*/, '').trim(),
      answer: pair.content.trim()
    });
  });

  // From definition lists
  contentClone.querySelectorAll('dl').forEach(dl => {
    const dts = dl.querySelectorAll('dt');
    const dds = dl.querySelectorAll('dd');
    dts.forEach((dt, i) => {
      if (dds[i]) {
        const q = dt.textContent?.trim() || '';
        const a = dds[i].textContent?.trim() || '';
        if (q.length > 10 && a.length > 20) {
          result.faqPairs!.push({ question: q, answer: a });
        }
      }
    });
  });

  // Deduplicate FAQ pairs
  const seen = new Set<string>();
  result.faqPairs = result.faqPairs!.filter(pair => {
    const key = pair.question.toLowerCase().substring(0, 50);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 15);

  // Clean up text
  let cleanText = fullText
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  result.text = cleanText;
  result.sentences = cleanText.split(/[.!?]+/).filter(s => s.trim().length > 10);

  return result;
}

/**
 * Create ContentInput from plain text (minimal extraction)
 */
export function extractFromText(text: string, options: { title?: string } = {}): ContentInput {
  const cleanText = text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  const sentences = cleanText.split(/[.!?]+/).filter(s => s.trim().length > 10);

  // Extract data points
  const dataPoints: string[] = [];
  const dataPatterns = [
    /(\d+(?:\.\d+)?%)/g,
    /\$[\d,]+(?:\.\d{2})?/gi
  ];
  dataPatterns.forEach(pattern => {
    const matches = cleanText.match(pattern) || [];
    matches.forEach(match => {
      if (!dataPoints.includes(match)) dataPoints.push(match);
    });
  });

  // Extract quotes
  const quotes: string[] = [];
  const quoteMatches = cleanText.match(/[""]([^""]+)[""]/g) || [];
  quoteMatches.forEach(quote => {
    if (quote.length > 20 && quote.length < 500) {
      quotes.push(quote.replace(/[""]/g, ''));
    }
  });

  // Check for FAQ patterns
  const faqPatterns = [/\bfaq\b/i, /frequently\s+asked/i, /q\s*&\s*a/i];
  const hasFAQ = faqPatterns.some(p => p.test(cleanText.toLowerCase()));

  return {
    text: cleanText,
    title: options.title || '',
    headings: [],
    paragraphs: [],
    lists: [],
    links: [],
    sentences,
    citations: [],
    quotes,
    dataPoints,
    hasSchemaMarkup: false,
    schemaTypes: [],
    hasFAQ,
    faqPairs: [],
    lastModified: null,
    datePublished: null,
    initialHtmlText: cleanText.split(/\s+/).slice(0, 100).join(' '),
    headingParagraphPairs: []
  };
}

function extractSchemaTypes(obj: any, types: string[]): void {
  if (Array.isArray(obj)) {
    obj.forEach(item => extractSchemaTypes(item, types));
  } else if (obj && typeof obj === 'object') {
    if (obj['@type']) {
      const schemaTypes = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
      schemaTypes.forEach(t => {
        if (!types.includes(t)) types.push(t);
      });
    }
    Object.values(obj).forEach(val => extractSchemaTypes(val, types));
  }
}
