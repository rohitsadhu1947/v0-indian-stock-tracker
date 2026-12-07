import { NextRequest, NextResponse } from 'next/server';
import { convertToYahooSymbol, type FundamentalData } from '@/lib/fundamentals-utils';
import https from 'https';
import { db } from '@/db'
import { fundamentalData as fundamentalDataTable } from '@/db/schema'
import { getAuthenticatedUserIdCompat } from '@/lib/multi-user-auth'

// Disable caching for this API route during development
export const dynamic = 'force-dynamic';

/**
 * Fetch data directly from Yahoo Finance HTTP API (more reliable than the library)
 * With 5 second timeout to prevent hanging
 */
async function fetchYahooFinanceDirect(yahooSymbol: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${yahooSymbol}?interval=1d&range=5d`;
    
    const timeout = setTimeout(() => {
      reject(new Error('Request timeout (5s)'));
    }, 5000);
    
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        clearTimeout(timeout);
        try {
          const json = JSON.parse(data);
          if (json.chart?.result?.[0]) {
            resolve(json.chart.result[0]);
          } else {
            reject(new Error('No data in response'));
          }
        } catch (e) {
          reject(e);
        }
      });
    });
    
    req.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

/**
 * Fetch quote summary from Yahoo Finance (for fundamentals)
 * With 5 second timeout to prevent hanging
 */
async function fetchYahooQuoteSummary(yahooSymbol: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${yahooSymbol}?modules=price,summaryDetail,financialData,defaultKeyStatistics`;
    
    const timeout = setTimeout(() => {
      reject(new Error('Request timeout (5s)'));
    }, 5000);
    
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        clearTimeout(timeout);
        try {
          const json = JSON.parse(data);
          if (json.quoteSummary?.result?.[0]) {
            resolve(json.quoteSummary.result[0]);
          } else {
            reject(new Error('No data in response'));
          }
        } catch (e) {
          reject(e);
        }
      });
    });
    
    req.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

/**
 * Persist fundamental data to DB (non-fatal on failure)
 */
async function saveFundamentalDataToDB(symbol: string, exchange: string, fundData: FundamentalData, fullData: any) {
  try {
    await db.insert(fundamentalDataTable).values({
      symbol: symbol.toUpperCase(),
      exchange,
      marketCap: fundData.marketCap ? String(fundData.marketCap) : null,
      peRatio: fundData.peRatio ?? null,
      pbRatio: fundData.pbRatio ?? null,
      dividendYield: fundData.dividendYield ?? null,
      debtToEquity: fundData.debtToEquity ?? null,
      roe: fundData.roe != null ? (typeof fundData.roe === 'number' && fundData.roe < 1 ? fundData.roe * 100 : fundData.roe) : null,
      sector: fundData.sector ?? null,
      industry: fundData.industry ?? null,
      data: fullData,
      score: null,
      signal: null,
      fetchedAt: new Date(),
    }).onConflictDoUpdate({
      target: [fundamentalDataTable.symbol, fundamentalDataTable.exchange],
      set: {
        marketCap: fundData.marketCap ? String(fundData.marketCap) : null,
        peRatio: fundData.peRatio ?? null,
        pbRatio: fundData.pbRatio ?? null,
        dividendYield: fundData.dividendYield ?? null,
        debtToEquity: fundData.debtToEquity ?? null,
        roe: fundData.roe != null ? (typeof fundData.roe === 'number' && fundData.roe < 1 ? fundData.roe * 100 : fundData.roe) : null,
        sector: fundData.sector ?? null,
        industry: fundData.industry ?? null,
        data: fullData,
        fetchedAt: new Date(),
      }
    })
    console.log(`💾 Saved fundamental data to DB for ${symbol}`)
  } catch (dbError) {
    console.error(`⚠️ Failed to save fundamental data to DB for ${symbol}:`, dbError)
  }
}

/**
 * GET /api/fundamentals/quote?symbol=RELIANCE&exchange=NSE
 *
 * Fetches comprehensive fundamental data for a stock from Yahoo Finance
 */
export async function GET(request: NextRequest) {
  const userId = await getAuthenticatedUserIdCompat()
  if (!userId) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  console.log('🚀 === FUNDAMENTALS API CALLED ===');

  try {
    const searchParams = request.nextUrl.searchParams;
    const symbol = searchParams.get('symbol');
    const exchange = (searchParams.get('exchange') || 'NSE').toUpperCase() as 'NSE' | 'BSE';
    
    console.log(`📥 Received request: symbol=${symbol}, exchange=${exchange}`);
    
    if (!symbol) {
      console.log('❌ No symbol provided');
      return NextResponse.json(
        { error: 'Symbol parameter is required' },
        { status: 400 }
      );
    }
    
    // Convert to Yahoo Finance format (e.g., RELIANCE -> RELIANCE.NS)
    const yahooSymbol = convertToYahooSymbol(symbol, exchange);
    
    console.log(`📊 Step 1: Trying Yahoo Finance Direct HTTP API for ${yahooSymbol}...`);
    
    // Fetch comprehensive data from Yahoo Finance using direct HTTP (more reliable)
    let result;
    try {
      result = await fetchYahooQuoteSummary(yahooSymbol);
      console.log(`✅ Yahoo Finance Direct HTTP API succeeded for ${yahooSymbol}`);
    } catch (yahooError: any) {
      console.error(`❌ Step 1 FAILED - Yahoo Finance Direct HTTP error for ${yahooSymbol}:`);
      console.error(`   Error message: ${yahooError.message}`);
      
      // The source did not answer. Hand-typed numbers used to be shown here; they were old and wrong, so show none.
      return NextResponse.json(
        { success: false, available: false, error: `No numbers for ${symbol.toUpperCase()} right now. The source did not answer.` },
        { status: 503 }
      );
    }
    
    if (!result) {
      return NextResponse.json(
        { error: `No data found for ${symbol}` },
        { status: 404 }
      );
    }
    
    console.log(`✅ Received comprehensive data for ${yahooSymbol}`);
    
    // Extract and structure the data
    const price = result.price;
    const summaryDetail = result.summaryDetail;
    const financialData = result.financialData;
    const keyStats = result.defaultKeyStatistics;
    
    console.log(`📊 Data modules received:`, {
      hasPrice: !!price,
      hasSummaryDetail: !!summaryDetail,
      hasFinancialData: !!financialData,
      hasKeyStats: !!keyStats
    });
    
    // Build FundamentalData object
    const fundamentalData: FundamentalData = {
      symbol: symbol.toUpperCase(),
      companyName: price?.longName || price?.shortName || symbol,
      sector: price?.sector,
      industry: price?.industry,
      
      // Valuation
      marketCap: price?.marketCap || 0,
      enterpriseValue: keyStats?.enterpriseValue,
      peRatio: summaryDetail?.trailingPE || summaryDetail?.forwardPE,
      pbRatio: keyStats?.priceToBook,
      pegRatio: keyStats?.pegRatio,
      priceToSales: keyStats?.priceToSalesTrailing12Months,
      
      // Profitability
      eps: keyStats?.trailingEps,
      roe: financialData?.returnOnEquity,
      roa: financialData?.returnOnAssets,
      profitMargin: financialData?.profitMargins,
      operatingMargin: financialData?.operatingMargins,
      
      // Financial Health
      debtToEquity: financialData?.debtToEquity,
      currentRatio: financialData?.currentRatio,
      quickRatio: financialData?.quickRatio,
      
      // Dividends
      dividendYield: summaryDetail?.dividendYield,
      payoutRatio: summaryDetail?.payoutRatio,
      dividendPerShare: summaryDetail?.dividendRate,
      
      // Growth
      revenueGrowth: financialData?.revenueGrowth,
      earningsGrowth: financialData?.earningsGrowth,
      revenuePerShare: financialData?.revenuePerShare,
      
      // Market Data
      fiftyTwoWeekHigh: summaryDetail?.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: summaryDetail?.fiftyTwoWeekLow,
      beta: summaryDetail?.beta || keyStats?.beta,
      averageVolume: summaryDetail?.averageVolume,
      
      // Analyst Ratings
      targetPrice: financialData?.targetMeanPrice,
      recommendationMean: financialData?.recommendationMean,
      numberOfAnalysts: financialData?.numberOfAnalystOpinions,
      
      // Book Value
      bookValue: keyStats?.bookValue,
      priceToBook: keyStats?.priceToBook,
      
      lastUpdated: new Date()
    };
    
    // Log some key metrics
    console.log(`📊 ${symbol} fundamentals:`);
    console.log(`   Market Cap: ₹${(fundamentalData.marketCap / 1e9).toFixed(2)}B`);
    console.log(`   P/E Ratio: ${fundamentalData.peRatio?.toFixed(2) || 'N/A'}`);
    console.log(`   ROE: ${fundamentalData.roe ? (fundamentalData.roe * 100).toFixed(1) + '%' : 'N/A'}`);
    console.log(`   Debt/Equity: ${fundamentalData.debtToEquity?.toFixed(2) || 'N/A'}`);

    await saveFundamentalDataToDB(symbol, exchange, fundamentalData, result);

    return NextResponse.json({
      success: true,
      data: fundamentalData,
      source: 'Yahoo Finance',
      timestamp: new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('❌ Error fetching fundamentals:', error);
    console.error('   Error stack:', error.stack);
    
    // Handle specific Yahoo Finance errors
    if (error.message?.includes('No data found') || error.message?.includes('Not Found')) {
      return NextResponse.json(
        { 
          error: `Symbol not found on Yahoo Finance`,
          suggestion: 'Try different exchange (NSE/BSE) or verify symbol spelling',
          details: error.message
        },
        { status: 404 }
      );
    }
    
    if (error.message?.includes('Too Many Requests') || error.message?.includes('429')) {
      return NextResponse.json(
        { 
          error: 'Rate limit exceeded',
          suggestion: 'Please wait a minute and try again',
          details: error.message 
        },
        { status: 429 }
      );
    }
    
    if (error.message?.includes('ECONNREFUSED') || error.message?.includes('network')) {
      return NextResponse.json(
        { 
          error: 'Network error connecting to Yahoo Finance',
          suggestion: 'Check your internet connection',
          details: error.message 
        },
        { status: 503 }
      );
    }
    
    return NextResponse.json(
      { 
        error: 'Failed to fetch fundamental data',
        suggestion: 'Try again or check console for details',
        details: error.message,
        errorType: error.name || 'Unknown'
      },
      { status: 500 }
    );
  }
}

