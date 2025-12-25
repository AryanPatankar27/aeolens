#!/usr/bin/env node

/**
 * AEO-Lens CLI
 * Usage: npx aeo-lens <url-or-file> [options]
 * 
 * Examples:
 *   npx aeo-lens https://example.com/article
 *   npx aeo-lens ./content.txt
 *   npx aeo-lens ./content.html --min-score 70
 *   npx aeo-lens https://example.com --json
 */

import { aeoAudit, aeoAuditWithRobots } from './advanced';
import { extractFromText } from './extractor';
import { AEOAnalyzer } from './analyzer';
import type { ContentInput, AEOAuditResult } from './types';

// ANSI color codes
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
};

function colorScore(score: number, inverse = false): string {
  if (inverse) {
    // For risk scores (lower is better)
    if (score <= 30) return `${colors.green}${score}${colors.reset}`;
    if (score <= 60) return `${colors.yellow}${score}${colors.reset}`;
    return `${colors.red}${score}${colors.reset}`;
  }
  // For regular scores (higher is better)
  if (score >= 70) return `${colors.green}${score}${colors.reset}`;
  if (score >= 40) return `${colors.yellow}${score}${colors.reset}`;
  return `${colors.red}${score}${colors.reset}`;
}

function printBanner(): void {
  console.log(`
${colors.cyan}${colors.bold}
    ╔═══════════════════════════════════════╗
    ║         🔍 AEO-LENS v1.0.0            ║
    ║   AI Engine Optimization Analyzer     ║
    ╚═══════════════════════════════════════╝
${colors.reset}`);
}

function printHelp(): void {
  printBanner();
  console.log(`
${colors.bold}USAGE:${colors.reset}
  npx aeo-lens <url-or-file> [options]

${colors.bold}ARGUMENTS:${colors.reset}
  <url-or-file>    URL to analyze or path to local file (.txt, .html, .md)

${colors.bold}OPTIONS:${colors.reset}
  --json           Output results as JSON
  --min-score <n>  Exit with code 1 if overall score < n (for CI/CD)
  --persona <p>    Set persona: consumer, technical, c-suite (default: consumer)
  --no-color       Disable colored output
  --help, -h       Show this help message

${colors.bold}EXAMPLES:${colors.reset}
  ${colors.dim}# Analyze a URL${colors.reset}
  npx aeo-lens https://example.com/blog/article

  ${colors.dim}# Analyze local file${colors.reset}
  npx aeo-lens ./my-content.txt

  ${colors.dim}# CI/CD: Fail if score below 70${colors.reset}
  npx aeo-lens ./content.md --min-score 70

  ${colors.dim}# Get JSON output${colors.reset}
  npx aeo-lens https://example.com --json

${colors.bold}EXIT CODES:${colors.reset}
  0    Success (score meets minimum)
  1    Score below minimum threshold
  2    Error (invalid input, network error, etc.)
`);
}

function printScoreBar(label: string, score: number, width = 30, inverse = false): void {
  const filled = Math.round((score / 100) * width);
  const empty = width - filled;
  
  let barColor = colors.green;
  if (inverse) {
    barColor = score <= 30 ? colors.green : score <= 60 ? colors.yellow : colors.red;
  } else {
    barColor = score >= 70 ? colors.green : score >= 40 ? colors.yellow : colors.red;
  }
  
  const bar = `${barColor}${'█'.repeat(filled)}${colors.dim}${'░'.repeat(empty)}${colors.reset}`;
  const scoreStr = colorScore(score, inverse);
  console.log(`  ${label.padEnd(20)} ${bar} ${scoreStr}/100`);
}

function printResults(audit: AEOAuditResult, url?: string): void {
  printBanner();
  
  if (url) {
    console.log(`${colors.dim}Analyzing: ${url}${colors.reset}\n`);
  }

  // ═══════════════════════════════════════════════════════════════
  // MAIN AEO SCORE
  // ═══════════════════════════════════════════════════════════════
  const grade = audit.overallScore >= 80 ? 'A' : 
                audit.overallScore >= 70 ? 'B' : 
                audit.overallScore >= 60 ? 'C' : 
                audit.overallScore >= 50 ? 'D' : 'F';
  const gradeColor = grade === 'A' || grade === 'B' ? colors.green : 
                     grade === 'C' ? colors.yellow : colors.red;
  
  console.log(`${colors.bold}${colors.cyan}╔═══════════════════════════════════════╗${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}║${colors.reset}           AEO SCORE: ${gradeColor}${colors.bold}${audit.overallScore}${colors.reset}              ${colors.cyan}║${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}║${colors.reset}           Grade: ${gradeColor}${colors.bold}${grade}${colors.reset}                    ${colors.cyan}║${colors.reset}`);
  console.log(`${colors.bold}${colors.cyan}╚═══════════════════════════════════════╝${colors.reset}\n`);

  // ═══════════════════════════════════════════════════════════════
  // QUICK STATS
  // ═══════════════════════════════════════════════════════════════
  console.log(`${colors.bold}${colors.cyan}═══ QUICK STATS ═══${colors.reset}\n`);
  
  const stats = [
    { label: 'Words', value: audit.details.wordCount || 0 },
    { label: 'FK Grade', value: audit.details.fleschKincaid?.toFixed(1) || '0' },
    { label: 'Headings', value: audit.details.headingCount || 0 },
    { label: 'Ext Links', value: audit.details.externalLinks || 0 },
    { label: 'Data Pts', value: audit.details.dataPoints || 0 },
    { label: 'Chunks', value: audit.details.answerBlocks?.optimalBlocks || 0 },
  ];
  
  const statsLine = stats.map(s => `${colors.cyan}${s.label}:${colors.reset} ${colors.bold}${s.value}${colors.reset}`).join('  │  ');
  console.log(`  ${statsLine}\n`);

  // ═══════════════════════════════════════════════════════════════
  // SCORE BREAKDOWN
  // ═══════════════════════════════════════════════════════════════
  console.log(`${colors.bold}${colors.cyan}═══ SCORE BREAKDOWN ═══${colors.reset}\n`);
  
  printScoreBar('Trust Score', audit.trustScore);
  printScoreBar('Extractability', audit.extractability);
  printScoreBar('Structure', audit.structureScore);
  printScoreBar('Hallucination Risk', audit.hallucinationRisk, 30, true);

  // ═══════════════════════════════════════════════════════════════
  // RETRIEVABILITY SCORE
  // ═══════════════════════════════════════════════════════════════
  console.log(`\n${colors.bold}${colors.cyan}═══ 🔍 RETRIEVABILITY SCORE ═══${colors.reset}\n`);
  
  const retrieveScore = audit.extractability || 75;
  const retrieveStatus = retrieveScore >= 75 ? 'CRAWLABLE' : retrieveScore >= 50 ? 'PARTIAL' : 'JS-BLOCKED';
  const retrieveColor = retrieveScore >= 75 ? colors.green : retrieveScore >= 50 ? colors.yellow : colors.red;
  
  // Gradient bar (red -> yellow -> green)
  const barWidth = 40;
  const filledWidth = Math.round((retrieveScore / 100) * barWidth);
  let gradientBar = '';
  for (let i = 0; i < barWidth; i++) {
    if (i < filledWidth) {
      if (i < barWidth * 0.33) gradientBar += `${colors.red}█${colors.reset}`;
      else if (i < barWidth * 0.66) gradientBar += `${colors.yellow}█${colors.reset}`;
      else gradientBar += `${colors.green}█${colors.reset}`;
    } else {
      gradientBar += `${colors.dim}░${colors.reset}`;
    }
  }
  
  console.log(`  ${gradientBar} ${colors.bold}${retrieveScore}%${colors.reset}`);
  console.log(`  Status: ${retrieveColor}${retrieveStatus}${colors.reset}\n`);

  // ═══════════════════════════════════════════════════════════════
  // SCHEMA "SPEAKING AI" VALIDATOR
  // ═══════════════════════════════════════════════════════════════
  console.log(`${colors.bold}${colors.cyan}═══ 📋 SCHEMA "SPEAKING AI" VALIDATOR ═══${colors.reset}\n`);
  
  const schemas = [
    { type: 'FAQPage', label: 'FAQ Page', icon: '❓' },
    { type: 'HowTo', label: 'How-To', icon: '📝' },
    { type: 'Article', label: 'Article', icon: '📰' },
    { type: 'Product', label: 'Product', icon: '🛍️' },
    { type: 'Review', label: 'Review', icon: '⭐' },
  ];
  
  const detectedSchemas = audit.details.schemaTypes || [];
  const hasFAQContent = audit.details.hasFAQ || false;
  
  schemas.forEach(schema => {
    const isDetected = detectedSchemas.some((t: string) => 
      t.toLowerCase().includes(schema.type.toLowerCase())
    );
    // Mark FAQ as detected if FAQ content exists
    const showDetected = isDetected || (schema.type === 'FAQPage' && hasFAQContent);
    
    const status = showDetected 
      ? `${colors.green}✓ DETECTED${colors.reset}` 
      : `${colors.red}✗ MISSING${colors.reset}`;
    console.log(`  ${schema.icon} ${schema.label.padEnd(12)} ${status}`);
  });

  // ═══════════════════════════════════════════════════════════════
  // SELF-CONTAINED CHUNKS AUDITOR
  // ═══════════════════════════════════════════════════════════════
  console.log(`\n${colors.bold}${colors.cyan}═══ 📦 SELF-CONTAINED CHUNKS AUDITOR ═══${colors.reset}\n`);
  
  const chunks = audit.details.answerBlocks;
  const goodChunks = chunks?.optimalBlocks || 0;
  const chunkStatus = goodChunks >= 3 ? colors.green : goodChunks >= 1 ? colors.yellow : colors.red;
  
  console.log(`  ${chunkStatus}${goodChunks}${colors.reset} citeable chunks found (target: 3+)`);
  console.log(`  ${colors.dim}Chunks are H2/H3 sections with 90-120 word direct answers${colors.reset}`);
  
  if (goodChunks === 0) {
    console.log(`\n  ${colors.yellow}Tip:${colors.reset} Add headings with direct answers below them.`);
    console.log(`  ${colors.dim}Example: "What is X?" followed by a 90-120 word explanation${colors.reset}`);
  }

  // ═══════════════════════════════════════════════════════════════
  // HALLUCINATION RISK METER
  // ═══════════════════════════════════════════════════════════════
  console.log(`\n${colors.bold}${colors.cyan}═══ ⚠️  HALLUCINATION RISK METER ═══${colors.reset}\n`);
  
  const riskScore = audit.hallucinationRisk;
  const riskColor = riskScore <= 30 ? colors.green : riskScore <= 60 ? colors.yellow : colors.red;
  const riskLabel = riskScore <= 30 ? 'LOW RISK' : riskScore <= 60 ? 'MEDIUM RISK' : 'HIGH RISK';
  
  // ASCII gauge
  console.log(`  ${colors.dim}LOW${colors.reset}                              ${colors.dim}HIGH${colors.reset}`);
  const needlePos = Math.round((riskScore / 100) * 36);
  let gauge = '  ';
  for (let i = 0; i < 38; i++) {
    if (i === needlePos) gauge += `${riskColor}▼${colors.reset}`;
    else if (i < 12) gauge += `${colors.green}─${colors.reset}`;
    else if (i < 25) gauge += `${colors.yellow}─${colors.reset}`;
    else gauge += `${colors.red}─${colors.reset}`;
  }
  console.log(gauge);
  console.log(`  ${riskColor}${colors.bold}${riskScore}%${colors.reset} - ${riskLabel}\n`);

  // ═══════════════════════════════════════════════════════════════
  // VAGUE CLAIMS DETECTOR
  // ═══════════════════════════════════════════════════════════════
  const vagueCount = audit.details.vagueClaims.count;
  if (vagueCount > 0) {
    console.log(`${colors.bold}${colors.cyan}═══ 🔎 VAGUE CLAIMS DETECTOR ═══${colors.reset}\n`);
    console.log(`  ${colors.yellow}${vagueCount}${colors.reset} vague terms found that may cause AI misinterpretation\n`);
    
    audit.details.vagueClaims.claims.slice(0, 5).forEach((c, i) => {
      const shortSentence = c.sentence.length > 55 
        ? c.sentence.substring(0, 55) + '...' 
        : c.sentence;
      console.log(`  ${colors.yellow}${i + 1}.${colors.reset} "${colors.red}${c.vagueWord}${colors.reset}" in: "${colors.dim}${shortSentence}${colors.reset}"`);
      console.log(`     ${colors.green}→ Fix:${colors.reset} ${c.suggestion}`);
    });
    if (vagueCount > 5) {
      console.log(`\n  ${colors.dim}... and ${vagueCount - 5} more vague terms${colors.reset}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // AMBIGUOUS PRONOUNS
  // ═══════════════════════════════════════════════════════════════
  const ambiguityCount = audit.details.ambiguity.totalIssues;
  if (ambiguityCount > 0) {
    console.log(`\n${colors.bold}${colors.cyan}═══ 👤 AMBIGUOUS PRONOUNS ═══${colors.reset}\n`);
    console.log(`  ${colors.yellow}${ambiguityCount}${colors.reset} pronouns found without clear antecedents\n`);
    
    audit.details.ambiguity.issues.slice(0, 3).forEach((issue, i) => {
      const shortContext = issue.context.length > 45 
        ? issue.context.substring(0, 45) + '...' 
        : issue.context;
      console.log(`  ${colors.yellow}${i + 1}.${colors.reset} "${colors.red}${issue.pronoun}${colors.reset}" in: "${colors.dim}${shortContext}${colors.reset}"`);
      console.log(`     ${colors.green}→ Fix:${colors.reset} Replace "${issue.pronoun}" with the specific noun/name`);
    });
    if (ambiguityCount > 3) {
      console.log(`\n  ${colors.dim}... and ${ambiguityCount - 3} more${colors.reset}`);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // ENTITY OPTIMIZER
  // ═══════════════════════════════════════════════════════════════
  if (audit.details.entities && audit.details.entities.length > 0) {
    console.log(`\n${colors.bold}${colors.cyan}═══ 🏷️  ENTITY OPTIMIZER ═══${colors.reset}\n`);
    
    const entityTags = audit.details.entities.slice(0, 8).map((e: any) => 
      `${colors.magenta}${e.entity}${colors.reset}${colors.dim}(${e.count})${colors.reset}`
    ).join('  ');
    console.log(`  ${entityTags}`);
    
    if (audit.details.topicCluster) {
      const cluster = audit.details.topicCluster;
      console.log(`\n  ${colors.cyan}Topic Cluster:${colors.reset} ${cluster.cluster} (${Math.round(cluster.score * 100)}% match)`);
      if (cluster.missing && cluster.missing.length > 0) {
        console.log(`  ${colors.yellow}Missing keywords:${colors.reset} ${cluster.missing.slice(0, 5).join(', ')}`);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // CITEABLE SNIPPET MOCK-UP
  // ═══════════════════════════════════════════════════════════════
  if (audit.details.citeableSentence) {
    console.log(`\n${colors.bold}${colors.cyan}═══ 💬 CITEABLE SNIPPET MOCK-UP ═══${colors.reset}\n`);
    
    const citeable = audit.details.citeableSentence;
    const ratingColor = citeable.rating === 'HIGH' ? colors.green : 
                        citeable.rating === 'MEDIUM' ? colors.yellow : colors.red;
    
    console.log(`  ${colors.dim}┌─────────────────────────────────────────────────────────┐${colors.reset}`);
    const text = citeable.text.length > 55 ? citeable.text.substring(0, 55) + '...' : citeable.text;
    console.log(`  ${colors.dim}│${colors.reset} "${text}"`);
    console.log(`  ${colors.dim}└─────────────────────────────────────────────────────────┘${colors.reset}`);
    console.log(`  Citeability: ${ratingColor}${citeable.rating}${colors.reset} (score: ${citeable.score})`);
  }

  // ═══════════════════════════════════════════════════════════════
  // ACTIONABLE FIXES
  // ═══════════════════════════════════════════════════════════════
  if (audit.actionableFixes.length > 0) {
    console.log(`\n${colors.bold}${colors.cyan}═══ 🔧 ACTIONABLE FIXES ═══${colors.reset}\n`);
    audit.actionableFixes.slice(0, 8).forEach((fix, i) => {
      console.log(`  ${colors.yellow}${i + 1}.${colors.reset} ${fix}`);
    });
  }

  console.log();
}

async function fetchURL(url: string): Promise<string> {
  // First, try to use Puppeteer for JavaScript-rendered pages
  try {
    const html = await fetchWithPuppeteer(url);
    if (html && html.length > 500) {
      return html;
    }
  } catch {
    // Puppeteer failed, fall back to HTTP fetch
  }

  // Fallback to HTTP fetch for static pages
  return fetchWithHTTP(url);
}

async function fetchWithPuppeteer(url: string): Promise<string> {
  // Try to find Chrome/Chromium executable
  const possiblePaths = [
    // Windows
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe',
    // Mac
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    // Linux
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/snap/bin/chromium',
  ];

  let executablePath: string | undefined;
  const fs = await import('fs');
  
  for (const p of possiblePaths) {
    if (p && fs.existsSync(p)) {
      executablePath = p;
      break;
    }
  }

  if (!executablePath) {
    throw new Error('Chrome not found');
  }

  const puppeteer = await import('puppeteer-core');
  
  console.log(`${colors.dim}Launching browser to render JavaScript...${colors.reset}`);
  
  const browser = await puppeteer.default.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1920,1080',
    ],
  });

  try {
    const page = await browser.newPage();
    
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36');
    
    await page.setViewport({ width: 1920, height: 1080 });
    
    // Navigate and wait for content to load
    await page.goto(url, { 
      waitUntil: 'networkidle2',
      timeout: 30000 
    });
    
    // Wait a bit more for dynamic content
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Scroll down to trigger lazy loading
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight / 2);
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Extract text content directly from the page
    const extractedContent = await page.evaluate(() => {
      // Remove unwanted elements
      const removeSelectors = [
        'script', 'style', 'nav', 'header', 'footer', 'aside',
        '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]',
        '.sidebar', '.comments', '.related', '.advertisement', '.ad',
        '.social-share', '.author-bio', '.newsletter', '.popup', '.modal'
      ];
      
      removeSelectors.forEach(selector => {
        document.querySelectorAll(selector).forEach(el => el.remove());
      });
      
      // Try to find the main article content
      const contentSelectors = [
        'article',
        '[role="main"]',
        'main',
        '.post-content',
        '.article-content', 
        '.article-body',
        '.entry-content',
        '.post-body',
        '.story-body',
        '.content-body',
        '#article-body',
        '.markdown-body',
        '.prose',
      ];
      
      for (const selector of contentSelectors) {
        const el = document.querySelector(selector) as HTMLElement | null;
        if (el) {
          const text = el.innerText || el.textContent || '';
          if (text.trim().length > 500) {
            return text.trim();
          }
        }
      }
      
      // Fallback: get all paragraph text
      const paragraphs = Array.from(document.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li'));
      const text = paragraphs
        .map(p => (p as HTMLElement).innerText || p.textContent || '')
        .filter(t => t.trim().length > 20)
        .join('\n\n');
      
      if (text.length > 500) {
        return text;
      }
      
      // Last resort: body text
      return document.body.innerText || document.body.textContent || '';
    });
    
    await browser.close();
    
    // Clean up the extracted text
    const cleanedText = extractedContent
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
    
    if (cleanedText.length < 200) {
      throw new Error('Not enough content extracted');
    }
    
    return cleanedText;
  } catch (err) {
    await browser.close();
    throw err;
  }
}

async function fetchWithHTTP(url: string): Promise<string> {
  const { request } = await import('undici');
  
  const configs = [
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'max-age=0',
        'Sec-Ch-Ua': '"Not A(Brand";v="99", "Google Chrome";v="121", "Chromium";v="121"',
        'Sec-Ch-Ua-Mobile': '?0',
        'Sec-Ch-Ua-Platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
      }
    },
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:122.0) Gecko/20100101 Firefox/122.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      }
    }
  ];

  let lastError: Error | null = null;

  for (const config of configs) {
    try {
      const { statusCode, body, headers: respHeaders } = await request(url, {
        method: 'GET',
        headers: config.headers,
        maxRedirections: 10,
        headersTimeout: 30000,
        bodyTimeout: 60000,
      });

      if (statusCode >= 200 && statusCode < 300) {
        return await body.text();
      }
      
      if (statusCode >= 300 && statusCode < 400) {
        const location = respHeaders['location'];
        if (location) {
          const locationStr = Array.isArray(location) ? location[0] : location;
          const redirectUrl = locationStr.startsWith('http') ? locationStr : new URL(locationStr, url).href;
          return fetchWithHTTP(redirectUrl);
        }
      }
      
      lastError = new Error(`HTTP ${statusCode}`);
      await body.dump();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  // Fallback: Try CORS proxies
  const corsProxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  ];

  for (const proxyUrl of corsProxies) {
    try {
      const { statusCode, body } = await request(proxyUrl, {
        method: 'GET',
        maxRedirections: 5,
      });
      
      if (statusCode >= 200 && statusCode < 300) {
        console.log(`${colors.yellow}Note: Fetched via proxy${colors.reset}`);
        return await body.text();
      }
      await body.dump();
    } catch {
      // Continue
    }
  }

  const domain = new URL(url).hostname;
  throw new Error(
    `Failed to fetch ${url}\n\n` +
    `${colors.yellow}The website "${domain}" could not be accessed.${colors.reset}\n\n` +
    `${colors.bold}Workarounds:${colors.reset}\n` +
    `  1. Save the page locally (Ctrl+S in browser) and run:\n` +
    `     npx aeo-lens ./saved-page.html\n\n` +
    `  2. Copy the article text to a .txt file and run:\n` +
    `     npx aeo-lens ./content.txt`
  );
}

function extractTextFromHTML(html: string): string {
  // Simple HTML to text extraction (works in Node.js without DOM)
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  // Parse options
  const options = {
    json: args.includes('--json'),
    noColor: args.includes('--no-color'),
    help: args.includes('--help') || args.includes('-h'),
    minScore: 0,
    persona: 'consumer' as 'consumer' | 'technical' | 'c-suite',
  };

  // Parse --min-score
  const minScoreIdx = args.indexOf('--min-score');
  if (minScoreIdx !== -1 && args[minScoreIdx + 1]) {
    options.minScore = parseInt(args[minScoreIdx + 1], 10);
  }

  // Parse --persona
  const personaIdx = args.indexOf('--persona');
  if (personaIdx !== -1 && args[personaIdx + 1]) {
    const p = args[personaIdx + 1];
    if (['consumer', 'technical', 'c-suite'].includes(p)) {
      options.persona = p as typeof options.persona;
    }
  }

  // Get input (first non-option argument)
  const input = args.find(arg => !arg.startsWith('--') && !arg.startsWith('-') && 
    args[args.indexOf(arg) - 1] !== '--min-score' && 
    args[args.indexOf(arg) - 1] !== '--persona');

  if (options.help || !input) {
    printHelp();
    process.exit(input ? 0 : 2);
  }

  // Disable colors if requested
  if (options.noColor) {
    Object.keys(colors).forEach(key => {
      (colors as any)[key] = '';
    });
  }

  try {
    let text: string;
    let url: string | undefined;
    let title: string | undefined;

    // Determine if input is URL or file
    if (input.startsWith('http://') || input.startsWith('https://')) {
      url = input;
      if (!options.json) {
        console.log(`${colors.dim}Fetching ${url}...${colors.reset}`);
      }
      const fetchedContent = await fetchURL(input);
      
      // Check if content looks like HTML or plain text
      if (fetchedContent.trim().startsWith('<') || fetchedContent.includes('</')) {
        text = extractTextFromHTML(fetchedContent);
        // Try to extract title from HTML
        const titleMatch = fetchedContent.match(/<title[^>]*>([^<]+)<\/title>/i);
        title = titleMatch ? titleMatch[1].trim() : undefined;
      } else {
        // Already plain text (from Puppeteer)
        text = fetchedContent;
      }
    } else {
      // Local file
      const fs = await import('fs');
      const path = await import('path');
      
      if (!fs.existsSync(input)) {
        console.error(`${colors.red}Error: File not found: ${input}${colors.reset}`);
        process.exit(2);
      }
      
      const content = fs.readFileSync(input, 'utf-8');
      title = path.basename(input);
      
      if (input.endsWith('.html') || input.endsWith('.htm')) {
        text = extractTextFromHTML(content);
      } else {
        text = content;
      }
    }

    if (text.length < 100) {
      console.error(`${colors.red}Error: Not enough content to analyze (minimum 100 characters)${colors.reset}`);
      process.exit(2);
    }

    // Extract and analyze
    const content = extractFromText(text, { title });
    
    let audit: AEOAuditResult;
    if (url) {
      audit = await aeoAuditWithRobots(content, url);
    } else {
      audit = aeoAudit(content);
    }

    // Output results
    if (options.json) {
      console.log(JSON.stringify(audit, null, 2));
    } else {
      printResults(audit, url);
    }

    // Check minimum score for CI/CD
    if (options.minScore > 0) {
      if (audit.overallScore < options.minScore) {
        if (!options.json) {
          console.log(`${colors.red}${colors.bold}✗ FAILED: Score ${audit.overallScore} is below minimum ${options.minScore}${colors.reset}\n`);
        }
        process.exit(1);
      } else {
        if (!options.json) {
          console.log(`${colors.green}${colors.bold}✓ PASSED: Score ${audit.overallScore} meets minimum ${options.minScore}${colors.reset}\n`);
        }
      }
    }

    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    if (options.json) {
      console.log(JSON.stringify({ error: message }));
    } else {
      console.error(`${colors.red}Error: ${message}${colors.reset}`);
    }
    process.exit(2);
  }
}

main();
