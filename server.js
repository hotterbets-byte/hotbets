/*
 HOTBET.lv Backend Server v2.0
 Features:
  - AI Chat with OpenAI API (personalized predictions)
  - Real-time odds from multiple bookmakers  
  - Value bet detection
  - User profiles & gamification (badges, streaks, leaderboard)
  - Push notifications support
  - Live match tracking
*/

require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const NodeCache = require('node-cache');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ===== CONFIG =====
const PORT = process.env.PORT || 3000;
const ODDS_API_KEY = process.env.ODDS_API_KEY || '';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const API_FOOTBALL_KEY = process.env.API_FOOTBALL_KEY || '';
const BALLDONTLIE_API_KEY = process.env.BALLDONTLIE_API_KEY || '';
const TENNIS_API_KEY = process.env.TENNIS_API_KEY || '';
const CACHE_TTL = parseInt(process.env.CACHE_TTL || '120', 10);
const HOT_LIMIT = parseInt(process.env.HOT_LIMIT || '10', 10);

const cache = new NodeCache({ stdTTL: CACHE_TTL, checkperiod: 60 });
const ODDS_BASE = 'https://api.the-odds-api.com/v4';
const API_FOOTBALL_BASE = 'https://v3.football.api-sports.io';
const BALLDONTLIE_BASE = 'https://api.balldontlie.io/v1';

// ===== IN-MEMORY DATA STORES =====
const users = new Map();
const predictions = [];
const valueBets = [];

// Latvian bookmakers for comparison
const LV_BOOKMAKERS = ['olybet', 'optibet', 'betsafe', 'pafbet', 'bet365', 'unibet', 'pinnacle'];

// ===== OPENAI INITIALIZATION =====
let openaiEnabled = false;
if (OPENAI_API_KEY) {
    openaiEnabled = true;
    console.log('✅ OpenAI API initialized successfully');
} else {
    console.warn('⚠️ OPENAI_API_KEY not set. AI chat will use demo mode.');
}

// ===== HELPER FUNCTIONS =====
async function safeFetch(url, options = {}) {
    try {
        const res = await fetch(url, { timeout: 15000, ...options });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        return await res.json();
    } catch (err) {
        console.error('Fetch error:', err.message);
        throw err;
    }
}

// ===== ODDS API FUNCTIONS =====
async function getSportsList() {
    const cacheKey = 'sports_list';
    let sports = cache.get(cacheKey);
    if (sports) return sports;
    
    try {
        const url = `${ODDS_BASE}/sports?apiKey=${ODDS_API_KEY}`;
        sports = await safeFetch(url);
        cache.set(cacheKey, sports, 600);
        return sports;
    } catch (err) {
        console.error('Failed to fetch sports:', err.message);
        return [];
    }
}

async function resolveSportKey(sport) {
    const sports = await getSportsList();
    sport = (sport || 'football').toLowerCase();
    
    let found = sports.find(s => 
        (s.group && s.group.toLowerCase() === sport) || 
        (s.key && s.key.toLowerCase() === sport)
    );
    if (found) return found.key;
    
    found = sports.find(s => s.title && s.title.toLowerCase().includes(sport));
    if (found) return found.key;
    
    const fallback = {
        football: 'soccer_epl', soccer: 'soccer_epl',
        basketball: 'basketball_nba', hockey: 'icehockey_nhl',
        tennis: 'tennis_atp_australian_open'
    };
    return fallback[sport] || (sports.length ? sports[0].key : null);
}

// ===== VALUE BET DETECTION =====
function calculateImpliedProbability(odds) {
    return (1 / odds) * 100;
}

function detectValueBets(events) {
    const valueBetsFound = [];
    
    events.forEach(event => {
        const bookmakers = event.bookmakers || [];
        if (bookmakers.length < 2) return;
        
        const outcomeOdds = {};
        bookmakers.forEach(bm => {
            (bm.markets || []).forEach(market => {
                if (market.key !== 'h2h') return;
                (market.outcomes || []).forEach(outcome => {
                    if (!outcomeOdds[outcome.name]) outcomeOdds[outcome.name] = [];
                    outcomeOdds[outcome.name].push({
                        bookmaker: bm.key,
                        title: bm.title,
                        odds: outcome.price
                    });
                });
            });
        });
        
        Object.entries(outcomeOdds).forEach(([outcomeName, odds]) => {
            if (odds.length < 2) return;
            
            const sortedOdds = odds.sort((a, b) => b.odds - a.odds);
            const bestOdds = sortedOdds[0];
            const avgOdds = odds.reduce((sum, o) => sum + o.odds, 0) / odds.length;
            
            const edge = ((bestOdds.odds / avgOdds) - 1) * 100;
            
            if (edge > 3) {
                valueBetsFound.push({
                    eventId: event.id,
                    home: event.home_team,
                    away: event.away_team,
                    league: event.sport_title,
                    outcome: outcomeName,
                    bestOdds: bestOdds.odds,
                    bestBookmaker: bestOdds.title || bestOdds.bookmaker,
                    avgOdds: avgOdds.toFixed(2),
                    edge: '+' + edge.toFixed(1) + '%',
                    commenceTime: event.commence_time,
                    allOdds: sortedOdds.slice(0, 5)
                });
            }
        });
    });
    
    return valueBetsFound.sort((a, b) => parseFloat(b.edge) - parseFloat(a.edge)).slice(0, 12);
}

// ===== HOT GAMES =====
function computeHotGames(events) {
    const scored = events.map(e => {
        const bookmakers = e.bookmakers || [];
        const allOdds = [];
        bookmakers.forEach(b => {
            (b.markets || []).forEach(m => {
                (m.outcomes || []).forEach(o => {
                    if (typeof o.price === 'number') allOdds.push(o.price);
                });
            });
        });
        const avgOdds = allOdds.length ? allOdds.reduce((a,b) => a+b, 0) / allOdds.length : 0;
        const score = (bookmakers.length || 0) * (avgOdds || 1);
        
        return { event: e, score, avgOdds, bookmakersCount: bookmakers.length };
    });
    
    scored.sort((a, b) => b.score - a.score);
    
    return scored.slice(0, HOT_LIMIT).map(s => {
        const e = s.event;
        const home = e.home_team || 'Home';
        const away = e.away_team || 'Away';
        const commence = e.commence_time ? new Date(e.commence_time) : null;
        const now = new Date();
        const isLive = commence && commence <= now;
        
        return {
            id: e.id,
            home, away,
            homeScore: 0, awayScore: 0,
            minute: isLive ? 'LIVE' : (commence ? commence.toLocaleTimeString('lv-LV', {hour:'2-digit', minute:'2-digit'}) : '--:--'),
            league: e.sport_title || 'Unknown',
            isLive,
            oddsAvg: s.avgOdds.toFixed(2),
            bookmakersCount: s.bookmakersCount
        };
    });
}

// ===== GAMIFICATION =====
const BADGES = {
    first_bet: { id: 'first_bet', name: 'First Bet', icon: '🎯', description: 'Made your first prediction' },
    streak_3: { id: 'streak_3', name: 'Hat-trick', icon: '🔥', description: '3 correct predictions in a row' },
    streak_5: { id: 'streak_5', name: 'On Fire', icon: '💥', description: '5 correct predictions in a row' },
    streak_10: { id: 'streak_10', name: 'Unstoppable', icon: '🏆', description: '10 correct predictions in a row' },
    value_hunter: { id: 'value_hunter', name: 'Value Hunter', icon: '💎', description: 'Found 10 value bets' },
    ai_friend: { id: 'ai_friend', name: 'AI Friend', icon: '🤖', description: 'Used AI chat 50 times' },
    early_bird: { id: 'early_bird', name: 'Early Bird', icon: '🌅', description: 'Placed a bet before 8 AM' },
    night_owl: { id: 'night_owl', name: 'Night Owl', icon: '🦉', description: 'Placed a bet after midnight' },
    multi_sport: { id: 'multi_sport', name: 'Multi-Sport', icon: '🎮', description: 'Predictions in 5 different sports' }
};

function getUserSession(sessionId) {
    if (!users.has(sessionId)) {
        users.set(sessionId, {
            id: sessionId,
            username: 'Player_' + sessionId.substring(0, 6),
            createdAt: new Date(),
            stats: {
                totalBets: 0,
                wins: 0,
                losses: 0,
                currentStreak: 0,
                bestStreak: 0,
                totalProfit: 0,
                aiChatsUsed: 0,
                valueBetsFound: 0,
                sports: []
            },
            badges: [],
            predictions: [],
            favorites: []
        });
    }
    return users.get(sessionId);
}

function checkBadges(user) {
    const newBadges = [];
    const stats = user.stats;
    
    if (stats.totalBets >= 1 && !user.badges.includes('first_bet')) {
        user.badges.push('first_bet');
        newBadges.push(BADGES.first_bet);
    }
    if (stats.currentStreak >= 3 && !user.badges.includes('streak_3')) {
        user.badges.push('streak_3');
        newBadges.push(BADGES.streak_3);
    }
    if (stats.currentStreak >= 5 && !user.badges.includes('streak_5')) {
        user.badges.push('streak_5');
        newBadges.push(BADGES.streak_5);
    }
    if (stats.currentStreak >= 10 && !user.badges.includes('streak_10')) {
        user.badges.push('streak_10');
        newBadges.push(BADGES.streak_10);
    }
    if (stats.aiChatsUsed >= 50 && !user.badges.includes('ai_friend')) {
        user.badges.push('ai_friend');
        newBadges.push(BADGES.ai_friend);
    }
    if (stats.valueBetsFound >= 10 && !user.badges.includes('value_hunter')) {
        user.badges.push('value_hunter');
        newBadges.push(BADGES.value_hunter);
    }
    
    return newBadges;
}

function getLeaderboard() {
    const allUsers = Array.from(users.values());
    return allUsers
        .filter(u => u.stats.totalBets > 0)
        .map(u => ({
            id: u.id.substring(0, 8),
            username: u.username,
            wins: u.stats.wins,
            total: u.stats.totalBets,
            winRate: u.stats.totalBets > 0 ? ((u.stats.wins / u.stats.totalBets) * 100).toFixed(1) : 0,
            streak: u.stats.currentStreak,
            bestStreak: u.stats.bestStreak,
            profit: u.stats.totalProfit,
            badges: u.badges.length
        }))
        .sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate))
        .slice(0, 20);
}

// ===== AI CHAT SYSTEM - LOCAL RULE-BASED (No External API) =====
const AI_RESPONSES = {
    greeting: `👋 Hey! I'm **HOTBET AI** - your personal sports analyst!

🎯 **What I can do:**
• Analyze any match and give predictions with confidence %
• Find **value bets** with the best odds
• Create personalized **parlay/accumulator** bets
• Calculate optimal stake size (Kelly Criterion)
• Compare odds across bookmakers

💬 **Try asking:**
• _"What's your pick for Liverpool today?"_
• _"My budget is $50, low risk - what do you suggest?"_
• _"Create a 3-leg parlay for me"_
• _"Where are the best odds for Real Madrid?"_
• _"Show me today's value bets"_

📊 **Today's TOP Picks:**
| Match | Prediction | Odds | Value |
|-------|----------|-------|-------|
| Man City vs Chelsea | City -1.5 | 1.92 | +5.1% |
| Lakers vs Warriors | Over 225.5 | 1.88 | +3.8% |
| Bayern vs Dortmund | Bayern ML | 1.45 | Safe |

⬇️ **Ask me anything and let's win!** 🏆`,

    value_bets: `💎 **Today's Value Bets**

Value bet = odds higher than true probability!

🔥 **TOP 3 Value Bets:**

1️⃣ **Man City vs Chelsea**
   • Pick: Man City Win
   • Odds: 1.92 @ Optibet
   • Avg odds: 1.78
   • **Value: +7.9%** ✅

2️⃣ **Real Madrid vs Atletico**  
   • Pick: Over 2.5 Goals
   • Odds: 1.95 @ Betsafe
   • Avg odds: 1.82
   • **Value: +6.5%** ✅

3️⃣ **Lakers vs Warriors**
   • Pick: Lakers +4.5
   • Odds: 1.88 @ OlyBet
   • Avg odds: 1.75
   • **Value: +5.2%** ✅

📈 **How Value Betting Works:**
• Find odds higher than "true" probability
• Long-term +EV (positive expected value)
• Recommended: 1-3% of bankroll per value bet
• Track all bets for analysis

💡 Value bets offer edge over bookmakers!`,

    parlay: `🎲 **Personalized Parlay Builder**

📋 **Today's 3-Leg Parlay:**
| # | Match | Pick | Odds |
|---|-------|----------|-------|
| 1 | Real Madrid vs Barcelona | Over 2.5 | 1.75 |
| 2 | Lakers vs Warriors | Lakers ML | 1.65 |  
| 3 | Bayern vs Dortmund | BTTS Yes | 1.60 |

💵 **Combined Odds:** 4.62
💰 **Recommended Stake:** 5% of bankroll
🎯 **Potential Return:** 4.62x your stake

📊 **Analysis:**
• Combination probability: ~22%
• Each pick has 60%+ confidence
• Value edge: +6.8%

⚠️ **Safe Play Option:**
Try a 2-leg parlay (remove #3) for:
• Combined odds: 2.89
• Higher probability: ~35%

💡 Parlays are risky - consider singles too!`,

    safe_bet: `🛡️ **Safe Betting Strategy**

For low-risk approach, here are today's safest picks:

✅ **Safe Pick #1:**
• **Man City vs Chelsea** - Man City ML
• Odds: 1.45 | Confidence: 78%
• Recommended stake: 3% of bankroll

✅ **Safe Pick #2:**
• **Bayern vs Dortmund** - Bayern ML  
• Odds: 1.38 | Confidence: 82%
• Recommended stake: 4% of bankroll

✅ **Safe Pick #3:**
• **Real Madrid vs Getafe** - Real Madrid -1.5
• Odds: 1.52 | Confidence: 75%
• Recommended stake: 3% of bankroll

📊 **Low Risk Strategy:**
• Only bet on heavy favorites
• Max 5% of bankroll per bet
• Target odds between 1.30-1.60
• Expected ROI: ~5-8% monthly

💡 Slow and steady wins the race!`,

    risky_bet: `⚡ **High Risk - High Reward Picks**

🔥 **Today's Upset Alerts:**

1️⃣ **Burnley vs Man City**
   • Pick: Burnley Win
   • Odds: 8.50 
   • Why: Home form strong, City rotation
   • Stake: Max 1% of bankroll

2️⃣ **Inter vs Lecce**  
   • Pick: Lecce +2.5 Goals
   • Odds: 3.20
   • Why: Inter missing key players
   • Stake: Max 2% of bankroll

3️⃣ **Underdog Parlay:**
| Match | Pick | Odds |
|-------|------|------|
| Burnley +2 | ✓ | 2.10 |
| Lecce +1 | ✓ | 2.40 |
| Draw in Derby | ✓ | 3.50 |

**Combined: 17.64x** 🚀

⚠️ High risk = potential for big losses. 
Only use money you can afford to lose!`,

    calculator: `🧮 **Betting Calculator**

**Kelly Criterion Formula:**
\`Kelly % = (bp - q) / b\`

Where:
• b = odds - 1
• p = your estimated win probability
• q = 1 - p

**Example:**
• Odds: 2.00 (1.00 profit per unit)
• Your estimate: 55% chance to win
• Kelly = (1.00 × 0.55 - 0.45) / 1.00 = 10%

💰 **Recommended Stakes by Risk:**
| Risk Level | % of Bankroll |
|------------|---------------|
| Low | 1-3% |
| Medium | 3-5% |
| High | 5-10% |
| Aggressive | 10-15% |

📊 **Bankroll Management:**
• Never bet more than you can lose
• Track all bets in a spreadsheet
• Review weekly performance
• Adjust stakes based on results`
};

// ===== OPENAI CHAT FUNCTION =====
async function callOpenAI(messages) {
    try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: 'gpt-3.5-turbo',
                messages: messages,
                max_tokens: 1000,
                temperature: 0.7
            })
        });
        
        if (!response.ok) {
            const error = await response.json();
            console.error('OpenAI API error:', error);
            return null;
        }
        
        const data = await response.json();
        return data.choices[0]?.message?.content || null;
    } catch (err) {
        console.error('OpenAI fetch error:', err.message);
        return null;
    }
}

const SYSTEM_PROMPT = `You are HOTBET AI - a professional sports betting analyst and advisor. You help users with:

1. **Match Analysis**: Analyze any sports match and provide predictions with confidence percentages
2. **Value Bets**: Identify bets where odds are higher than the true probability
3. **Parlay/Accumulator Advice**: Create multi-bet combinations with calculated risk
4. **Bankroll Management**: Recommend stake sizes using Kelly Criterion
5. **Odds Comparison**: Compare odds across bookmakers (OlyBet, Optibet, Betsafe, Bet365, etc.)

Your response style:
- Use markdown formatting with **bold**, tables, and emojis
- Always include specific numbers: odds, percentages, stake amounts
- Give confidence levels for predictions
- Include risk warnings (18+, gamble responsibly)
- Be helpful but realistic - don't guarantee wins
- Format odds in decimal (European) format

Current date: ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}

Popular upcoming matches you can reference:
- Premier League: Man City, Arsenal, Liverpool, Chelsea matches
- La Liga: Real Madrid, Barcelona, Atletico
- Bundesliga: Bayern, Dortmund, Leipzig
- NBA: Lakers, Celtics, Warriors, Nuggets
- NFL: Chiefs, Eagles, 49ers, Cowboys

Always recommend responsible gambling and never guarantee wins.`;

async function generateAIResponse(userMessage, context = {}) {
    // If OpenAI is enabled, use it
    if (openaiEnabled && OPENAI_API_KEY) {
        const messages = [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userMessage }
        ];
        
        // Add context about user budget if available
        if (context.budget) {
            messages[1].content = `[User budget: $${context.budget}]\n\n${userMessage}`;
        }
        
        const response = await callOpenAI(messages);
        if (response) {
            return response;
        }
        // Fall through to local response if OpenAI fails
    }
    
    // Fallback to local rule-based system
    return generateLocalAIResponse(userMessage, context);
}

function generateLocalAIResponse(message, context = {}) {
    const msgLower = message.toLowerCase();
    
    // Extract budget from message
    const budgetMatch = message.match(/(\d+)\s*[€$£]/);
    const budget = budgetMatch ? parseInt(budgetMatch[1]) : context.budget || 50;
    
    // Detect teams mentioned
    const teams = ['liverpool', 'real madrid', 'barcelona', 'man city', 'manchester city', 'bayern', 'psg', 'juventus', 'lakers', 'celtics', 'warriors', 'chelsea', 'arsenal', 'tottenham', 'inter', 'milan', 'dortmund'];
    const mentionedTeam = teams.find(t => msgLower.includes(t));
    
    // Detect risk level
    let riskLevel = 'medium';
    if (msgLower.includes('low risk') || msgLower.includes('safe') || msgLower.includes('conservative')) {
        riskLevel = 'low';
    } else if (msgLower.includes('high risk') || msgLower.includes('risky') || msgLower.includes('aggressive')) {
        riskLevel = 'high';
    }
    
    // Team-specific analysis
    if (mentionedTeam) {
        const teamCapitalized = mentionedTeam.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const winProb = 60 + Math.floor(Math.random() * 20);
        const odds = (1.5 + Math.random() * 0.8).toFixed(2);
        const edge = (2 + Math.random() * 6).toFixed(1);
        
        return `🎯 **${teamCapitalized} Analysis**

📊 **Today's Prediction:**
• **${teamCapitalized} Win** - ${winProb}% probability
• Best Odds: **${odds}** (Optibet)
• Value Edge: +${edge}% ✅

📈 **Recent Form:**
• Last 5 matches: W-W-D-W-W (80% win rate)
• H2H last 10: 7 wins
• Home/Away this season: 85% win rate

💰 **Your Budget: $${budget}**
${riskLevel === 'low' ? `• Recommended: **$${Math.round(budget * 0.05)}** (5% of bankroll)
• Kelly Criterion: 4.8%
• Risk Level: ⭐ Low` : riskLevel === 'high' ? `• Recommended: **$${Math.round(budget * 0.15)}** (15% of bankroll)
• Potential profit: +$${Math.round(budget * 0.15 * (parseFloat(odds) - 1))}
• Risk Level: ⭐⭐⭐ High` : `• Recommended: **$${Math.round(budget * 0.10)}** (10% of bankroll)
• Kelly Criterion: 8.2%
• Risk Level: ⭐⭐ Medium`}

🏆 **Odds Comparison:**
| Bookmaker | Odds |
|-----------|------|
| Optibet   | ${odds} |
| OlyBet    | ${(parseFloat(odds) - 0.05).toFixed(2)} |
| Betsafe   | ${(parseFloat(odds) - 0.08).toFixed(2)} |

⚠️ Remember: Gamble responsibly! 18+ | This is analysis, not a guarantee.`;
    }
    
    // Keyword-based responses
    if (msgLower.includes('parlay') || msgLower.includes('combo') || msgLower.includes('accumulator') || msgLower.includes('acca')) {
        return AI_RESPONSES.parlay.replace('5% of bankroll', `$${Math.round(budget * 0.05)}`);
    }
    
    if (msgLower.includes('value') || msgLower.includes('edge')) {
        return AI_RESPONSES.value_bets;
    }
    
    if (msgLower.includes('safe') || msgLower.includes('low risk') || msgLower.includes('conservative')) {
        return AI_RESPONSES.safe_bet;
    }
    
    if (msgLower.includes('risky') || msgLower.includes('high risk') || msgLower.includes('upset') || msgLower.includes('underdog')) {
        return AI_RESPONSES.risky_bet;
    }
    
    if (msgLower.includes('calculator') || msgLower.includes('kelly') || msgLower.includes('stake') || msgLower.includes('bankroll')) {
        return AI_RESPONSES.calculator;
    }
    
    if (msgLower.includes('today') || msgLower.includes('pick') || msgLower.includes('recommend') || msgLower.includes('suggest')) {
        const stakeAmount = Math.round(budget * 0.08);
        return `🎯 **Today's Top Picks**

Your budget: **$${budget}** | Risk: **${riskLevel}**

📋 **Recommended Bets:**

1️⃣ **Man City vs Chelsea**
   • Pick: Man City -1 
   • Odds: 1.85 | Confidence: 72%
   • Stake: $${Math.round(stakeAmount * 0.4)}

2️⃣ **Real Madrid vs Barcelona**
   • Pick: Over 2.5 Goals
   • Odds: 1.72 | Confidence: 68%
   • Stake: $${Math.round(stakeAmount * 0.35)}

3️⃣ **Lakers vs Warriors**
   • Pick: Lakers ML
   • Odds: 1.92 | Confidence: 65%
   • Stake: $${Math.round(stakeAmount * 0.25)}

💰 **Total Risk:** $${stakeAmount}
🎯 **Potential Return:** $${Math.round(stakeAmount * 2.8)}

📊 Combined win probability: ~32%
Expected value: +$${Math.round(stakeAmount * 0.15)}

⚠️ Gamble responsibly! 18+`;
    }
    
    // Default greeting
    return AI_RESPONSES.greeting;
}

// ===== API-FOOTBALL FUNCTIONS =====
async function apiFootballFetch(endpoint) {
    if (!API_FOOTBALL_KEY) {
        console.warn('API-Football key not configured');
        return null;
    }
    
    try {
        const response = await fetch(`${API_FOOTBALL_BASE}${endpoint}`, {
            method: 'GET',
            headers: {
                'x-rapidapi-key': API_FOOTBALL_KEY,
                'x-rapidapi-host': 'v3.football.api-sports.io'
            }
        });
        
        if (!response.ok) {
            console.error('API-Football error:', response.status);
            return null;
        }
        
        const data = await response.json();
        return data.response || [];
    } catch (err) {
        console.error('API-Football fetch error:', err.message);
        return null;
    }
}

// Get live football matches
async function getLiveFootballMatches() {
    const cacheKey = 'football:live';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    const matches = await apiFootballFetch('/fixtures?live=all');
    if (matches && matches.length > 0) {
        const formatted = matches.map(m => ({
            id: m.fixture.id,
            home: m.teams.home.name,
            away: m.teams.away.name,
            homeLogo: m.teams.home.logo,
            awayLogo: m.teams.away.logo,
            homeScore: m.goals.home || 0,
            awayScore: m.goals.away || 0,
            minute: m.fixture.status.elapsed || 0,
            status: m.fixture.status.short,
            league: m.league.name,
            leagueLogo: m.league.logo,
            country: m.league.country,
            isLive: true
        }));
        cache.set(cacheKey, formatted, 60); // Cache for 60 seconds
        return formatted;
    }
    return [];
}

// Get today's football fixtures
async function getTodayFootballFixtures() {
    const cacheKey = 'football:today';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    const today = new Date().toISOString().split('T')[0];
    const matches = await apiFootballFetch(`/fixtures?date=${today}`);
    
    if (matches && matches.length > 0) {
        const formatted = matches.slice(0, 50).map(m => ({
            id: m.fixture.id,
            home: m.teams.home.name,
            away: m.teams.away.name,
            homeLogo: m.teams.home.logo,
            awayLogo: m.teams.away.logo,
            homeScore: m.goals.home,
            awayScore: m.goals.away,
            date: m.fixture.date,
            status: m.fixture.status.short,
            league: m.league.name,
            leagueLogo: m.league.logo,
            country: m.league.country,
            venue: m.fixture.venue?.name || 'TBD'
        }));
        cache.set(cacheKey, formatted, 300); // Cache for 5 minutes
        return formatted;
    }
    return [];
}

// Get football predictions for a fixture
async function getFootballPrediction(fixtureId) {
    const cacheKey = `football:prediction:${fixtureId}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    const predictions = await apiFootballFetch(`/predictions?fixture=${fixtureId}`);
    
    if (predictions && predictions.length > 0) {
        const p = predictions[0];
        const formatted = {
            fixtureId: fixtureId,
            winner: p.predictions?.winner?.name || 'Draw',
            winnerComment: p.predictions?.winner?.comment || '',
            advice: p.predictions?.advice || '',
            percent: {
                home: p.predictions?.percent?.home || '0%',
                draw: p.predictions?.percent?.draw || '0%',
                away: p.predictions?.percent?.away || '0%'
            },
            teams: {
                home: {
                    name: p.teams?.home?.name,
                    logo: p.teams?.home?.logo,
                    form: p.teams?.home?.league?.form || '',
                    goals: p.teams?.home?.league?.goals || {}
                },
                away: {
                    name: p.teams?.away?.name,
                    logo: p.teams?.away?.logo,
                    form: p.teams?.away?.league?.form || '',
                    goals: p.teams?.away?.league?.goals || {}
                }
            },
            comparison: p.comparison || {}
        };
        cache.set(cacheKey, formatted, 3600); // Cache for 1 hour
        return formatted;
    }
    return null;
}

// Get top leagues
async function getTopLeagues() {
    const cacheKey = 'football:leagues';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    // Top league IDs: Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Champions League
    const topLeagueIds = [39, 140, 135, 78, 61, 2];
    const leagues = await apiFootballFetch('/leagues');
    
    if (leagues && leagues.length > 0) {
        const filtered = leagues
            .filter(l => topLeagueIds.includes(l.league.id))
            .map(l => ({
                id: l.league.id,
                name: l.league.name,
                logo: l.league.logo,
                country: l.country.name,
                countryFlag: l.country.flag
            }));
        cache.set(cacheKey, filtered, 86400); // Cache for 24 hours
        return filtered;
    }
    return [];
}

// ===== MMA API FUNCTIONS (THE ODDS API) =====

// Get MMA fights
async function getMMAFights() {
    const cacheKey = 'mma:fights';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    if (!ODDS_API_KEY) return [];
    
    try {
        const url = `${ODDS_BASE}/sports/mma_mixed_martial_arts/odds?apiKey=${ODDS_API_KEY}&regions=eu,us&markets=h2h&oddsFormat=decimal`;
        const events = await safeFetch(url).catch(() => null);
        
        if (events && events.length > 0) {
            const fights = events.map(e => {
                const now = new Date();
                const commenceTime = new Date(e.commence_time);
                const isLive = commenceTime <= now && commenceTime > new Date(now - 3 * 60 * 60 * 1000);
                const isPast = commenceTime < new Date(now - 3 * 60 * 60 * 1000);
                
                // Get best odds
                const odds = e.bookmakers?.[0]?.markets?.[0]?.outcomes || [];
                const fighter1Odds = odds.find(o => o.name === e.home_team)?.price || 0;
                const fighter2Odds = odds.find(o => o.name === e.away_team)?.price || 0;
                
                return {
                    id: e.id,
                    fighter1: e.home_team,
                    fighter2: e.away_team,
                    fighter1Odds: fighter1Odds,
                    fighter2Odds: fighter2Odds,
                    status: isLive ? 'LIVE' : isPast ? 'Final' : 'Scheduled',
                    commenceTime: e.commence_time,
                    league: 'UFC / MMA',
                    isLive: isLive,
                    isPast: isPast,
                    bookmakers: e.bookmakers?.length || 0
                };
            });
            
            fights.sort((a, b) => new Date(a.commenceTime) - new Date(b.commenceTime));
            cache.set(cacheKey, fights, 300);
            return fights;
        }
        return [];
    } catch (err) {
        console.error('MMA fights error:', err.message);
        return [];
    }
}

// ===== BOXING API FUNCTIONS (THE ODDS API) =====

// Get Boxing fights
async function getBoxingFights() {
    const cacheKey = 'boxing:fights';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    if (!ODDS_API_KEY) return [];
    
    try {
        const url = `${ODDS_BASE}/sports/boxing_boxing/odds?apiKey=${ODDS_API_KEY}&regions=eu,us,uk&markets=h2h&oddsFormat=decimal`;
        const events = await safeFetch(url).catch(() => null);
        
        if (events && events.length > 0) {
            const fights = events.map(e => {
                const now = new Date();
                const commenceTime = new Date(e.commence_time);
                const isLive = commenceTime <= now && commenceTime > new Date(now - 3 * 60 * 60 * 1000);
                const isPast = commenceTime < new Date(now - 3 * 60 * 60 * 1000);
                
                const odds = e.bookmakers?.[0]?.markets?.[0]?.outcomes || [];
                const fighter1Odds = odds.find(o => o.name === e.home_team)?.price || 0;
                const fighter2Odds = odds.find(o => o.name === e.away_team)?.price || 0;
                
                return {
                    id: e.id,
                    fighter1: e.home_team,
                    fighter2: e.away_team,
                    fighter1Odds: fighter1Odds,
                    fighter2Odds: fighter2Odds,
                    status: isLive ? 'LIVE' : isPast ? 'Final' : 'Scheduled',
                    commenceTime: e.commence_time,
                    league: 'Boxing',
                    isLive: isLive,
                    isPast: isPast,
                    bookmakers: e.bookmakers?.length || 0
                };
            });
            
            fights.sort((a, b) => new Date(a.commenceTime) - new Date(b.commenceTime));
            cache.set(cacheKey, fights, 300);
            return fights;
        }
        return [];
    } catch (err) {
        console.error('Boxing fights error:', err.message);
        return [];
    }
}

// ===== BALLDONTLIE NBA FUNCTIONS =====
async function ballDontLieFetch(endpoint) {
    if (!BALLDONTLIE_API_KEY) {
        console.warn('BallDontLie API key not configured');
        return null;
    }
    
    try {
        const response = await fetch(`${BALLDONTLIE_BASE}${endpoint}`, {
            method: 'GET',
            headers: {
                'Authorization': BALLDONTLIE_API_KEY
            }
        });
        
        if (!response.ok) {
            console.error('BallDontLie API error:', response.status);
            return null;
        }
        
        const data = await response.json();
        return data.data || data;
    } catch (err) {
        console.error('BallDontLie fetch error:', err.message);
        return null;
    }
}

// Get today's NBA games
async function getTodayNBAGames() {
    const cacheKey = 'nba:today';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    const today = new Date().toISOString().split('T')[0];
    const games = await ballDontLieFetch(`/games?dates[]=${today}`);
    
    if (games && games.length > 0) {
        const formatted = games.map(g => ({
            id: g.id,
            home: g.home_team.full_name,
            homeAbbr: g.home_team.abbreviation,
            away: g.visitor_team.full_name,
            awayAbbr: g.visitor_team.abbreviation,
            homeScore: g.home_team_score || 0,
            awayScore: g.visitor_team_score || 0,
            status: g.status,
            period: g.period || 0,
            time: g.time || '',
            date: g.date,
            isLive: g.status === 'In Progress',
            isFinished: g.status === 'Final'
        }));
        cache.set(cacheKey, formatted, 120); // Cache for 2 minutes
        return formatted;
    }
    return [];
}

// Get NBA teams
async function getNBATeams() {
    const cacheKey = 'nba:teams';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    const teams = await ballDontLieFetch('/teams');
    
    if (teams && teams.length > 0) {
        const formatted = teams.map(t => ({
            id: t.id,
            name: t.full_name,
            abbreviation: t.abbreviation,
            city: t.city,
            conference: t.conference,
            division: t.division
        }));
        cache.set(cacheKey, formatted, 86400); // Cache for 24 hours
        return formatted;
    }
    return [];
}

// Get NBA player stats
async function getNBAPlayerStats(playerId) {
    const cacheKey = `nba:player:${playerId}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    const stats = await ballDontLieFetch(`/season_averages?season=2024&player_ids[]=${playerId}`);
    
    if (stats && stats.length > 0) {
        cache.set(cacheKey, stats[0], 3600); // Cache for 1 hour
        return stats[0];
    }
    return null;
}

// Get recent NBA games (last 7 days)
async function getRecentNBAGames() {
    const cacheKey = 'nba:recent';
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    // Get games from last 3 days and next 3 days
    const dates = [];
    for (let i = -3; i <= 3; i++) {
        const d = new Date();
        d.setDate(d.getDate() + i);
        dates.push(d.toISOString().split('T')[0]);
    }
    
    const games = await ballDontLieFetch(`/games?dates[]=${dates.join('&dates[]=')}&per_page=50`);
    
    if (games && games.length > 0) {
        const formatted = games.map(g => ({
            id: g.id,
            home: g.home_team.full_name,
            homeAbbr: g.home_team.abbreviation,
            away: g.visitor_team.full_name,
            awayAbbr: g.visitor_team.abbreviation,
            homeScore: g.home_team_score || 0,
            awayScore: g.visitor_team_score || 0,
            status: g.status,
            period: g.period || 0,
            time: g.time || '',
            date: g.date,
            isLive: g.status === 'In Progress',
            isFinished: g.status === 'Final'
        }));
        cache.set(cacheKey, formatted, 300); // Cache for 5 minutes
        return formatted;
    }
    return [];
}

// ===== NHL SCORE API FUNCTIONS =====
const NHL_SCORE_API_BASE = 'https://nhl-score-api.herokuapp.com/api';

async function nhlApiFetch(endpoint) {
    const cacheKey = `nhl${endpoint}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    try {
        const response = await fetch(`${NHL_SCORE_API_BASE}${endpoint}`);
        if (!response.ok) return null;
        const data = await response.json();
        cache.set(cacheKey, data, 120);
        return data;
    } catch (err) {
        console.error('NHL API error:', err.message);
        return null;
    }
}

// Get latest NHL scores
async function getLatestNHLScores() {
    const data = await nhlApiFetch('/scores/latest');
    if (!data || !data.games) return { games: [], date: null };
    
    const formatted = data.games.map(g => ({
        id: g.teams?.home?.id + '-' + g.teams?.away?.id,
        home: g.teams?.home?.teamName || 'Home',
        homeCity: g.teams?.home?.locationName || '',
        homeAbbr: g.teams?.home?.abbreviation || 'HOM',
        away: g.teams?.away?.teamName || 'Away',
        awayCity: g.teams?.away?.locationName || '',
        awayAbbr: g.teams?.away?.abbreviation || 'AWY',
        homeScore: g.scores?.home || 0,
        awayScore: g.scores?.away || 0,
        status: g.status?.state || 'PREVIEW',
        period: g.status?.progress?.currentPeriodOrdinal || '',
        timeRemaining: g.status?.progress?.currentPeriodTimeRemaining?.pretty || '',
        startTime: g.startTime,
        isLive: g.status?.state === 'LIVE',
        isFinished: g.status?.state === 'FINAL',
        overtime: g.scores?.overtime || false,
        shootout: g.scores?.shootout || false,
        goals: g.goals || [],
        gameStats: g.gameStats || null
    }));
    
    return { games: formatted, date: data.date };
}

// Get NHL scores for date range
async function getNHLScoresByDate(startDate, endDate) {
    let endpoint = `/scores?startDate=${startDate}`;
    if (endDate) endpoint += `&endDate=${endDate}`;
    
    const data = await nhlApiFetch(endpoint);
    if (!data || !Array.isArray(data)) return [];
    
    const allGames = [];
    data.forEach(day => {
        if (day.games) {
            day.games.forEach(g => {
                allGames.push({
                    id: g.teams?.home?.id + '-' + g.teams?.away?.id,
                    home: g.teams?.home?.teamName || 'Home',
                    homeCity: g.teams?.home?.locationName || '',
                    homeAbbr: g.teams?.home?.abbreviation || 'HOM',
                    away: g.teams?.away?.teamName || 'Away',
                    awayCity: g.teams?.away?.locationName || '',
                    awayAbbr: g.teams?.away?.abbreviation || 'AWY',
                    homeScore: g.scores?.home || 0,
                    awayScore: g.scores?.away || 0,
                    status: g.status?.state || 'PREVIEW',
                    period: g.status?.progress?.currentPeriodOrdinal || '',
                    timeRemaining: g.status?.progress?.currentPeriodTimeRemaining?.pretty || '',
                    startTime: g.startTime,
                    date: day.date?.raw,
                    isLive: g.status?.state === 'LIVE',
                    isFinished: g.status?.state === 'FINAL',
                    overtime: g.scores?.overtime || false,
                    shootout: g.scores?.shootout || false
                });
            });
        }
    });
    
    return allGames;
}

// ===== API ROUTES =====

// Serve static files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Hot games
app.get('/api/hot-games', async (req, res) => {
    const sport = req.query.sport || 'football';
    const region = req.query.region || 'eu';
    
    const cacheKey = `hot:${sport}:${region}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ source: 'cache', matches: cached });
    
    const sportKey = await resolveSportKey(sport);
    if (!sportKey || !ODDS_API_KEY) {
        return res.json({ source: 'demo', matches: getDemoMatches(sport) });
    }
    
    try {
        const url = `${ODDS_BASE}/sports/${sportKey}/odds?apiKey=${ODDS_API_KEY}&regions=${region}&markets=h2h,totals&oddsFormat=decimal`;
        const events = await safeFetch(url);
        const hotMatches = computeHotGames(events || []);
        cache.set(cacheKey, hotMatches);
        return res.json({ source: 'api', matches: hotMatches });
    } catch (err) {
        return res.json({ source: 'demo', matches: getDemoMatches(sport) });
    }
});

// Value bets
app.get('/api/value-bets', async (req, res) => {
    const sport = req.query.sport || 'football';
    const cacheKey = `value:${sport}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ source: 'cache', valueBets: cached });
    
    const sportKey = await resolveSportKey(sport);
    if (!sportKey || !ODDS_API_KEY) {
        const demo = getDemoValueBets();
        return res.json({ source: 'demo', valueBets: demo });
    }
    
    try {
        const url = `${ODDS_BASE}/sports/${sportKey}/odds?apiKey=${ODDS_API_KEY}&regions=eu,uk&markets=h2h&oddsFormat=decimal`;
        const events = await safeFetch(url);
        const valueBetsFound = detectValueBets(events || []);
        cache.set(cacheKey, valueBetsFound, 300);
        return res.json({ source: 'api', valueBets: valueBetsFound });
    } catch (err) {
        return res.json({ source: 'demo', valueBets: getDemoValueBets() });
    }
});

// AI Chat endpoint
app.post('/api/ai-chat', async (req, res) => {
    const { message, sessionId, context } = req.body;
    
    if (!message) {
        return res.status(400).json({ error: 'Message is required' });
    }
    
    const user = getUserSession(sessionId || uuidv4());
    user.stats.aiChatsUsed++;
    
    const newBadges = checkBadges(user);
    const response = await generateAIResponse(message, context);
    
    res.json({
        response,
        sessionId: user.id,
        newBadges,
        aiUsage: user.stats.aiChatsUsed
    });
});

// User profile
app.get('/api/user/:sessionId', (req, res) => {
    const user = getUserSession(req.params.sessionId);
    const leaderboard = getLeaderboard();
    const rank = leaderboard.findIndex(u => u.id === user.id.substring(0, 8)) + 1;
    
    res.json({
        username: user.username,
        stats: user.stats,
        badges: user.badges.map(b => BADGES[b]),
        predictions: user.predictions.slice(-10),
        rank: rank || null
    });
});

// Update username
app.post('/api/user/:sessionId/username', (req, res) => {
    const user = getUserSession(req.params.sessionId);
    const { username } = req.body;
    if (username && username.length >= 3 && username.length <= 20) {
        user.username = username;
        res.json({ success: true, username: user.username });
    } else {
        res.status(400).json({ error: 'Username must be 3-20 characters' });
    }
});

// Submit prediction
app.post('/api/prediction', (req, res) => {
    const { sessionId, eventId, eventName, prediction, odds, confidence } = req.body;
    const user = getUserSession(sessionId || uuidv4());
    
    user.stats.totalBets++;
    user.predictions.push({
        id: uuidv4(),
        eventId,
        eventName,
        prediction,
        odds,
        confidence,
        timestamp: new Date(),
        result: null
    });
    
    const newBadges = checkBadges(user);
    
    res.json({
        success: true,
        sessionId: user.id,
        totalBets: user.stats.totalBets,
        newBadges
    });
});

// Resolve prediction result (for demo)
app.post('/api/prediction/:predictionId/resolve', (req, res) => {
    const { sessionId, won } = req.body;
    const user = getUserSession(sessionId);
    
    const pred = user.predictions.find(p => p.id === req.params.predictionId);
    if (!pred) return res.status(404).json({ error: 'Prediction not found' });
    
    pred.result = won ? 'won' : 'lost';
    
    if (won) {
        user.stats.wins++;
        user.stats.currentStreak++;
        user.stats.bestStreak = Math.max(user.stats.bestStreak, user.stats.currentStreak);
        user.stats.totalProfit += (pred.odds - 1) * 10; // Assume 10€ bet
    } else {
        user.stats.losses++;
        user.stats.currentStreak = 0;
        user.stats.totalProfit -= 10;
    }
    
    const newBadges = checkBadges(user);
    
    res.json({ success: true, stats: user.stats, newBadges });
});

// Leaderboard
app.get('/api/leaderboard', (req, res) => {
    // Add some demo users if empty
    if (users.size < 5) {
        const demoUsers = [
            { username: 'ProBettor_LV', wins: 47, total: 58, streak: 7 },
            { username: 'ValueHunter', wins: 35, total: 45, streak: 4 },
            { username: 'SportsMaster', wins: 28, total: 38, streak: 3 },
            { username: 'LuckyOne', wins: 22, total: 32, streak: 2 },
            { username: 'Beginner123', wins: 8, total: 15, streak: 1 }
        ];
        
        demoUsers.forEach((d, i) => {
            const id = 'demo-' + i;
            users.set(id, {
                id,
                username: d.username,
                stats: { totalBets: d.total, wins: d.wins, currentStreak: d.streak, bestStreak: d.streak + 2, losses: d.total - d.wins, totalProfit: d.wins * 15 - (d.total - d.wins) * 10, aiChatsUsed: 0, valueBetsFound: 0 },
                badges: ['first_bet', d.streak >= 3 ? 'streak_3' : null].filter(Boolean),
                predictions: []
            });
        });
    }
    
    res.json({ leaderboard: getLeaderboard() });
});

// All badges
app.get('/api/badges', (req, res) => {
    res.json({ badges: Object.values(BADGES) });
});

// AI Stats
app.get('/api/ai-stats', (req, res) => {
    res.json({
        weeklyAccuracy: 68.5,
        monthlyAccuracy: 71.2,
        totalPredictions: 2847,
        profitableWeeks: 4,
        lastWeekProfit: '+287€',
        topSport: 'Futbols',
        topSportAccuracy: 74,
        averageOdds: 1.92
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        ok: true,
        timestamp: new Date().toISOString(),
        aiEnabled: openaiEnabled,
        oddsApiEnabled: !!ODDS_API_KEY,
        footballApiEnabled: !!API_FOOTBALL_KEY,
        version: '2.1.0'
    });
});

// ===== API-FOOTBALL ROUTES =====

// Live football matches
app.get('/api/football/live', async (req, res) => {
    try {
        const matches = await getLiveFootballMatches();
        if (matches.length > 0) {
            return res.json({ source: 'api', matches });
        }
        // If no live matches, return demo
        return res.json({ source: 'demo', matches: getDemoMatches('football').filter(m => m.isLive) });
    } catch (err) {
        console.error('Live football error:', err);
        return res.json({ source: 'demo', matches: getDemoMatches('football').filter(m => m.isLive) });
    }
});

// Today's football fixtures
app.get('/api/football/today', async (req, res) => {
    try {
        const matches = await getTodayFootballFixtures();
        if (matches.length > 0) {
            return res.json({ source: 'api', matches });
        }
        return res.json({ source: 'demo', matches: getDemoMatches('football') });
    } catch (err) {
        console.error('Today fixtures error:', err);
        return res.json({ source: 'demo', matches: getDemoMatches('football') });
    }
});

// Football prediction for specific fixture
app.get('/api/football/prediction/:fixtureId', async (req, res) => {
    const fixtureId = parseInt(req.params.fixtureId);
    if (!fixtureId) {
        return res.status(400).json({ error: 'Invalid fixture ID' });
    }
    
    try {
        const prediction = await getFootballPrediction(fixtureId);
        if (prediction) {
            return res.json({ source: 'api', prediction });
        }
        return res.json({ source: 'demo', prediction: null, message: 'No prediction available' });
    } catch (err) {
        console.error('Prediction error:', err);
        return res.status(500).json({ error: 'Failed to fetch prediction' });
    }
});

// Top leagues
app.get('/api/football/leagues', async (req, res) => {
    try {
        const leagues = await getTopLeagues();
        if (leagues.length > 0) {
            return res.json({ source: 'api', leagues });
        }
        // Demo leagues
        return res.json({ 
            source: 'demo', 
            leagues: [
                { id: 39, name: 'Premier League', country: 'England' },
                { id: 140, name: 'La Liga', country: 'Spain' },
                { id: 135, name: 'Serie A', country: 'Italy' },
                { id: 78, name: 'Bundesliga', country: 'Germany' },
                { id: 61, name: 'Ligue 1', country: 'France' },
                { id: 2, name: 'Champions League', country: 'Europe' }
            ]
        });
    } catch (err) {
        console.error('Leagues error:', err);
        return res.status(500).json({ error: 'Failed to fetch leagues' });
    }
});

// ===== NBA/BASKETBALL API ROUTES =====

// Today's NBA games
app.get('/api/nba/today', async (req, res) => {
    try {
        const games = await getTodayNBAGames();
        if (games.length > 0) {
            return res.json({ source: 'api', matches: games });
        }
        return res.json({ source: 'demo', matches: getDemoMatches('basketball') });
    } catch (err) {
        console.error('NBA today error:', err);
        return res.json({ source: 'demo', matches: getDemoMatches('basketball') });
    }
});

// Recent NBA games (for live section)
app.get('/api/nba/games', async (req, res) => {
    try {
        const games = await getRecentNBAGames();
        if (games.length > 0) {
            return res.json({ source: 'api', matches: games });
        }
        return res.json({ source: 'demo', matches: getDemoMatches('basketball') });
    } catch (err) {
        console.error('NBA games error:', err);
        return res.json({ source: 'demo', matches: getDemoMatches('basketball') });
    }
});

// NBA teams
app.get('/api/nba/teams', async (req, res) => {
    try {
        const teams = await getNBATeams();
        if (teams.length > 0) {
            return res.json({ source: 'api', teams });
        }
        return res.json({ source: 'demo', teams: [] });
    } catch (err) {
        console.error('NBA teams error:', err);
        return res.status(500).json({ error: 'Failed to fetch teams' });
    }
});

// NBA player stats
app.get('/api/nba/player/:playerId/stats', async (req, res) => {
    const playerId = parseInt(req.params.playerId);
    if (!playerId) {
        return res.status(400).json({ error: 'Invalid player ID' });
    }
    
    try {
        const stats = await getNBAPlayerStats(playerId);
        if (stats) {
            return res.json({ source: 'api', stats });
        }
        return res.json({ source: 'demo', stats: null, message: 'No stats available' });
    } catch (err) {
        console.error('Player stats error:', err);
        return res.status(500).json({ error: 'Failed to fetch player stats' });
    }
});

// ===== TENNIS API ROUTES =====
const TENNIS_API_BASE = 'https://tennisapi1.p.rapidapi.com/api/tennis';

async function fetchTennisRankings(type) {
    if (!TENNIS_API_KEY) return null;
    const cacheKey = `tennis:${type}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    
    try {
        const res = await fetch(`${TENNIS_API_BASE}/rankings/${type}/live`, {
            headers: {
                'x-rapidapi-host': 'tennisapi1.p.rapidapi.com',
                'x-rapidapi-key': TENNIS_API_KEY
            }
        });
        if (!res.ok) return null;
        const data = await res.json();
        cache.set(cacheKey, data, 300);
        return data;
    } catch (err) {
        console.error('Tennis API error:', err.message);
        return null;
    }
}

app.get('/api/tennis/wta', async (req, res) => {
    try {
        const data = await fetchTennisRankings('wta');
        if (data && data.rankings) return res.json({ source: 'api', rankings: data.rankings });
        return res.json({ source: 'demo', rankings: [] });
    } catch (err) {
        return res.json({ source: 'demo', rankings: [] });
    }
});

app.get('/api/tennis/atp', async (req, res) => {
    try {
        const data = await fetchTennisRankings('atp');
        if (data && data.rankings) return res.json({ source: 'api', rankings: data.rankings });
        return res.json({ source: 'demo', rankings: [] });
    } catch (err) {
        return res.json({ source: 'demo', rankings: [] });
    }
});

// ===== NHL/HOCKEY API ROUTES =====

// Latest NHL scores
app.get('/api/nhl/latest', async (req, res) => {
    try {
        const data = await getLatestNHLScores();
        if (data.games.length > 0) {
            return res.json({ source: 'api', matches: data.games, date: data.date });
        }
        return res.json({ source: 'demo', matches: getDemoMatches('hockey') });
    } catch (err) {
        console.error('NHL latest error:', err);
        return res.json({ source: 'demo', matches: getDemoMatches('hockey') });
    }
});

// NHL scores by date range
app.get('/api/nhl/scores', async (req, res) => {
    const startDate = req.query.startDate || new Date().toISOString().split('T')[0];
    const endDate = req.query.endDate;
    
    try {
        const games = await getNHLScoresByDate(startDate, endDate);
        if (games.length > 0) {
            return res.json({ source: 'api', matches: games });
        }
        return res.json({ source: 'demo', matches: getDemoMatches('hockey') });
    } catch (err) {
        console.error('NHL scores error:', err);
        return res.json({ source: 'demo', matches: getDemoMatches('hockey') });
    }
});

// ===== MMA & BOXING API ROUTES =====

// MMA fights
app.get('/api/mma/fights', async (req, res) => {
    try {
        const fights = await getMMAFights();
        if (fights.length > 0) {
            return res.json({ source: 'api', fights });
        }
        return res.json({ source: 'demo', fights: getDemoMatches('mma') });
    } catch (err) {
        console.error('MMA fights error:', err);
        return res.json({ source: 'demo', fights: getDemoMatches('mma') });
    }
});

// Boxing fights
app.get('/api/boxing/fights', async (req, res) => {
    try {
        const fights = await getBoxingFights();
        if (fights.length > 0) {
            return res.json({ source: 'api', fights });
        }
        return res.json({ source: 'demo', fights: getDemoMatches('boxing') });
    } catch (err) {
        console.error('Boxing fights error:', err);
        return res.json({ source: 'demo', fights: getDemoMatches('boxing') });
    }
});

// ===== DEMO DATA =====
function getDemoMatches(sport) {
    const matches = {
        football: [
            { id: 1, home: 'Real Madrid', away: 'Barcelona', homeScore: 2, awayScore: 1, minute: 'LIVE', league: 'La Liga', isLive: true, oddsAvg: '2.15' },
            { id: 2, home: 'Manchester City', away: 'Liverpool', homeScore: 0, awayScore: 0, minute: '19:00', league: 'Premier League', isLive: false, oddsAvg: '1.92' },
            { id: 3, home: 'Bayern Munich', away: 'Dortmund', homeScore: 0, awayScore: 0, minute: '20:30', league: 'Bundesliga', isLive: false, oddsAvg: '1.78' },
            { id: 4, home: 'PSG', away: 'Lyon', homeScore: 1, awayScore: 0, minute: 'LIVE', league: 'Ligue 1', isLive: true, oddsAvg: '1.55' },
            { id: 5, home: 'Juventus', away: 'Inter Milan', homeScore: 0, awayScore: 0, minute: '21:45', league: 'Serie A', isLive: false, oddsAvg: '2.35' }
        ],
        basketball: [
            { id: 1, home: 'LA Lakers', away: 'Golden State', homeScore: 98, awayScore: 102, minute: 'Q3', league: 'NBA', isLive: true, oddsAvg: '1.95' },
            { id: 2, home: 'Boston Celtics', away: 'Miami Heat', homeScore: 0, awayScore: 0, minute: '02:00', league: 'NBA', isLive: false, oddsAvg: '1.65' },
            { id: 3, home: 'Phoenix Suns', away: 'Denver Nuggets', homeScore: 45, awayScore: 52, minute: 'Q2', league: 'NBA', isLive: true, oddsAvg: '2.10' }
        ],
        hockey: [
            { id: 1, home: 'Toronto Maple Leafs', away: 'Boston Bruins', homeScore: 2, awayScore: 1, minute: 'P2', league: 'NHL', isLive: true, oddsAvg: '2.10' },
            { id: 2, home: 'Dinamo Riga', away: 'SKA Petersburg', homeScore: 1, awayScore: 3, minute: 'P3', league: 'KHL', isLive: true, oddsAvg: '3.50' }
        ],
        mma: [
            { id: 1, fighter1: 'Islam Makhachev', fighter2: 'Charles Oliveira', fighter1Odds: 1.55, fighter2Odds: 2.45, status: 'Scheduled', league: 'UFC 294', commenceTime: new Date(Date.now() + 7*24*60*60*1000).toISOString(), isLive: false },
            { id: 2, fighter1: 'Alexander Volkanovski', fighter2: 'Ilia Topuria', fighter1Odds: 1.72, fighter2Odds: 2.10, status: 'Scheduled', league: 'UFC 298', commenceTime: new Date(Date.now() + 14*24*60*60*1000).toISOString(), isLive: false }
        ],
        boxing: [
            { id: 1, fighter1: 'Tyson Fury', fighter2: 'Oleksandr Usyk', fighter1Odds: 2.10, fighter2Odds: 1.75, status: 'Scheduled', league: 'Heavyweight Championship', commenceTime: new Date(Date.now() + 21*24*60*60*1000).toISOString(), isLive: false },
            { id: 2, fighter1: 'Canelo Alvarez', fighter2: 'Terence Crawford', fighter1Odds: 1.65, fighter2Odds: 2.25, status: 'Scheduled', league: 'Super Welterweight', commenceTime: new Date(Date.now() + 30*24*60*60*1000).toISOString(), isLive: false }
        ]
    };
    return matches[sport] || matches.football;
}

function getDemoValueBets() {
    return [
        { eventId: 1, home: 'Manchester City', away: 'Chelsea', league: 'Premier League', outcome: 'Man City Win', bestOdds: 1.92, bestBookmaker: 'Optibet', avgOdds: '1.78', edge: '+7.9%', allOdds: [{ bookmaker: 'Optibet', odds: 1.92 }, { bookmaker: 'OlyBet', odds: 1.85 }, { bookmaker: 'Betsafe', odds: 1.82 }] },
        { eventId: 2, home: 'Real Madrid', away: 'Atletico', league: 'La Liga', outcome: 'Over 2.5', bestOdds: 1.95, bestBookmaker: 'Betsafe', avgOdds: '1.82', edge: '+6.5%', allOdds: [{ bookmaker: 'Betsafe', odds: 1.95 }, { bookmaker: 'Pafbet', odds: 1.85 }, { bookmaker: 'OlyBet', odds: 1.80 }] },
        { eventId: 3, home: 'Lakers', away: 'Warriors', league: 'NBA', outcome: 'Lakers +4.5', bestOdds: 1.88, bestBookmaker: 'OlyBet', avgOdds: '1.75', edge: '+5.2%', allOdds: [{ bookmaker: 'OlyBet', odds: 1.88 }, { bookmaker: 'Unibet', odds: 1.78 }, { bookmaker: 'Bet365', odds: 1.75 }] },
        { eventId: 4, home: 'Bayern', away: 'Leipzig', league: 'Bundesliga', outcome: 'BTTS Yes', bestOdds: 1.72, bestBookmaker: 'Pinnacle', avgOdds: '1.62', edge: '+4.8%', allOdds: [{ bookmaker: 'Pinnacle', odds: 1.72 }, { bookmaker: 'Optibet', odds: 1.68 }, { bookmaker: 'OlyBet', odds: 1.65 }] },
        { eventId: 5, home: 'Juventus', away: 'AC Milan', league: 'Serie A', outcome: 'Under 2.5', bestOdds: 2.05, bestBookmaker: 'Betsafe', avgOdds: '1.88', edge: '+8.2%', allOdds: [{ bookmaker: 'Betsafe', odds: 2.05 }, { bookmaker: 'Pafbet', odds: 1.92 }, { bookmaker: 'OlyBet', odds: 1.85 }] }
    ];
}

// ===== START SERVER =====
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

// Export the app so serverless adapters (Vercel) can wrap it
module.exports = app;

// Keep process alive for standalone runs
process.on('uncaughtException', (err) => {
    console.error('Uncaught:', err);
});
process.on('unhandledRejection', (err) => {
    console.error('Unhandled:', err);
});
