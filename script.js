/**
 * HotBet Premium - Interactive Betting Platform v2.0
 * Features: AI Chat, Value Bets, Gamification, Live Scores
 */

// ==================== CONFIGURATION ====================
const CONFIG = {
    API_BASE: 'http://localhost:3000/api',
    REFRESH_INTERVAL: 30000,
    PARTICLE_COUNT: 80
};

// ==================== STATE MANAGEMENT ====================
let state = {
    games: [],
    valueBets: [],
    userProfile: null,
    leaderboard: [],
    chatHistory: [],
    isLoading: false,
    darkMode: true
};

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    initParticles();
    initNavigation();
    initHotGames();
    initAIChat();
    initValueBets();
    initGamification();
    initCalculator();
    initCharts();
    initAnimations();
    
    // Auto-refresh data
    setInterval(() => {
        initHotGames();
        loadValueBets();
    }, CONFIG.REFRESH_INTERVAL);
});

// ==================== PARTICLES BACKGROUND ====================
function initParticles() {
    if (typeof particlesJS !== 'undefined') {
        particlesJS('particles-js', {
            particles: {
                number: { value: CONFIG.PARTICLE_COUNT, density: { enable: true, value_area: 800 } },
                color: { value: ['#FFD700', '#FF6B35', '#00D4FF', '#7C3AED'] },
                shape: { type: 'circle' },
                opacity: { value: 0.5, random: true, anim: { enable: true, speed: 1, opacity_min: 0.1 } },
                size: { value: 3, random: true, anim: { enable: true, speed: 2, size_min: 0.1 } },
                line_linked: { enable: true, distance: 150, color: '#FFD700', opacity: 0.2, width: 1 },
                move: { enable: true, speed: 2, direction: 'none', random: true, straight: false, out_mode: 'out' }
            },
            interactivity: {
                detect_on: 'canvas',
                events: { onhover: { enable: true, mode: 'grab' }, onclick: { enable: true, mode: 'push' } },
                modes: { grab: { distance: 140, line_linked: { opacity: 0.5 } }, push: { particles_nb: 4 } }
            },
            retina_detect: true
        });
    }
}

// ==================== NAVIGATION ====================
function initNavigation() {
    const navbar = document.querySelector('.navbar');
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar?.classList.add('scrolled');
        } else {
            navbar?.classList.remove('scrolled');
        }
    });

    // Smooth scroll for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });
}

// ==================== HOT GAMES / LIVE SCORES ====================
let currentSport = 'football';

async function initHotGames() {
    const container = document.getElementById('liveMatchesContainer');
    if (!container) return;

    // Setup sport tabs
    document.querySelectorAll('.sport-tab').forEach(tab => {
        tab.addEventListener('click', async function() {
            document.querySelectorAll('.sport-tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            currentSport = this.dataset.sport;
            await loadLiveMatches();
        });
    });

    await loadLiveMatches();
}

async function loadLiveMatches() {
    const container = document.getElementById('liveMatchesContainer');
    if (!container) return;

    showLoading(container);

    try {
        let endpoint;
        switch(currentSport) {
            case 'football':
                endpoint = `${CONFIG.API_BASE}/football/live`;
                break;
            case 'basketball':
                endpoint = `${CONFIG.API_BASE}/nba/games`;
                break;
            case 'hockey':
                endpoint = `${CONFIG.API_BASE}/nhl/latest`;
                break;
            case 'mma':
                endpoint = `${CONFIG.API_BASE}/mma/fights`;
                break;
            case 'boxing':
                endpoint = `${CONFIG.API_BASE}/boxing/fights`;
                break;
            default:
                endpoint = `${CONFIG.API_BASE}/hot-games?sport=${currentSport}`;
        }
            
        const response = await fetch(endpoint);
        
        if (!response.ok) throw new Error('API Error');
        
        const data = await response.json();
        const matches = data.matches || data.fights || [];
        
        if (currentSport === 'football' && matches.length > 0) {
            renderFootballLiveMatches(container, matches);
        } else if (currentSport === 'basketball' && matches.length > 0) {
            renderNBAMatches(container, matches);
        } else if (currentSport === 'hockey' && matches.length > 0) {
            renderNHLMatches(container, matches);
        } else if (currentSport === 'mma' && matches.length > 0) {
            renderMMAFights(container, matches);
        } else if (currentSport === 'boxing' && matches.length > 0) {
            renderBoxingFights(container, matches);
        } else if (matches.length > 0) {
            renderHotGames(container, matches);
        } else {
            renderDemoGames(container);
        }
        
        // Update stats
        document.getElementById('totalMatches').textContent = matches.length;
        document.getElementById('lastUpdate').textContent = new Date().toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
        
    } catch (error) {
        console.error('Live matches error:', error);
        renderDemoGames(container);
    }
}

function renderFootballLiveMatches(container, matches) {
    if (!matches || matches.length === 0) {
        renderDemoGames(container);
        return;
    }

    container.innerHTML = `
        <div class="row g-3">
            ${matches.slice(0, 12).map((match, i) => `
                <div class="col-lg-4 col-md-6">
                    <div class="match-card glass-card animate__animated animate__fadeInUp" style="animation-delay: ${i * 0.05}s">
                        <div class="match-header">
                            <div class="league-info">
                                ${match.leagueLogo ? `<img src="${match.leagueLogo}" alt="" class="league-logo">` : ''}
                                <span class="league-name">${match.league}</span>
                            </div>
                            <span class="live-indicator">
                                <span class="live-dot"></span>
                                ${match.status === 'HT' ? 'HT' : match.minute + "'"}
                            </span>
                        </div>
                        <div class="match-teams">
                            <div class="team-row">
                                ${match.homeLogo ? `<img src="${match.homeLogo}" alt="" class="team-logo-img">` : '<i class="fas fa-shield-alt team-logo-icon"></i>'}
                                <span class="team-name">${match.home}</span>
                                <span class="team-score ${match.homeScore > match.awayScore ? 'winning' : ''}">${match.homeScore}</span>
                            </div>
                            <div class="team-row">
                                ${match.awayLogo ? `<img src="${match.awayLogo}" alt="" class="team-logo-img">` : '<i class="fas fa-shield-alt team-logo-icon"></i>'}
                                <span class="team-name">${match.away}</span>
                                <span class="team-score ${match.awayScore > match.homeScore ? 'winning' : ''}">${match.awayScore}</span>
                            </div>
                        </div>
                        <div class="match-footer">
                            <span class="country-tag">
                                <i class="fas fa-globe"></i> ${match.country}
                            </span>
                            <button class="btn btn-sm btn-prediction" onclick="getMatchPrediction(${match.id})">
                                <i class="fas fa-brain"></i> AI
                            </button>
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

async function getMatchPrediction(fixtureId) {
    try {
        const response = await fetch(`${CONFIG.API_BASE}/football/prediction/${fixtureId}`);
        const data = await response.json();
        
        if (data.prediction) {
            const p = data.prediction;
            showPredictionModal(p);
        } else {
            alert('No prediction available for this match');
        }
    } catch (error) {
        console.error('Prediction error:', error);
    }
}

function showPredictionModal(prediction) {
    const modal = document.createElement('div');
    modal.className = 'prediction-modal';
    modal.innerHTML = `
        <div class="prediction-content glass-card">
            <button class="close-btn" onclick="this.parentElement.parentElement.remove()">
                <i class="fas fa-times"></i>
            </button>
            <h3><i class="fas fa-brain"></i> AI Prediction</h3>
            <div class="prediction-teams">
                <span>${prediction.teams?.home?.name || 'Home'}</span>
                <span class="vs">VS</span>
                <span>${prediction.teams?.away?.name || 'Away'}</span>
            </div>
            <div class="prediction-advice">
                <strong>💡 Advice:</strong> ${prediction.advice}
            </div>
            <div class="prediction-percentages">
                <div class="pct-bar">
                    <span>Home</span>
                    <div class="bar"><div class="fill home" style="width: ${prediction.percent.home}"></div></div>
                    <span>${prediction.percent.home}</span>
                </div>
                <div class="pct-bar">
                    <span>Draw</span>
                    <div class="bar"><div class="fill draw" style="width: ${prediction.percent.draw}"></div></div>
                    <span>${prediction.percent.draw}</span>
                </div>
                <div class="pct-bar">
                    <span>Away</span>
                    <div class="bar"><div class="fill away" style="width: ${prediction.percent.away}"></div></div>
                    <span>${prediction.percent.away}</span>
                </div>
            </div>
            <div class="prediction-winner">
                <strong>🏆 Predicted Winner:</strong> ${prediction.winner}
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

window.getMatchPrediction = getMatchPrediction;

// ==================== NBA RENDER ====================
function renderNBAMatches(container, matches) {
    if (!matches || matches.length === 0) {
        renderDemoGames(container);
        return;
    }

    // NBA team colors (simplified)
    const teamColors = {
        'LAL': '#552583', 'GSW': '#1D428A', 'BOS': '#007A33', 'MIA': '#98002E',
        'PHX': '#1D1160', 'DEN': '#0E2240', 'MIL': '#00471B', 'PHI': '#006BB6',
        'LAC': '#C8102E', 'DAL': '#00538C', 'BKN': '#000000', 'NYK': '#F58426',
        'CHI': '#CE1141', 'TOR': '#CE1141', 'ATL': '#E03A3E', 'CLE': '#6F263D'
    };

    container.innerHTML = `
        <div class="row g-3">
            ${matches.slice(0, 12).map((game, i) => `
                <div class="col-lg-4 col-md-6">
                    <div class="match-card nba-card glass-card animate__animated animate__fadeInUp" style="animation-delay: ${i * 0.05}s">
                        <div class="match-header">
                            <div class="league-info">
                                <i class="fas fa-basketball" style="color: #f97316;"></i>
                                <span class="league-name">NBA</span>
                            </div>
                            <span class="game-status ${game.isLive ? 'live-indicator' : game.isFinished ? 'finished' : 'scheduled'}">
                                ${game.isLive ? `<span class="live-dot"></span> Q${game.period}` : 
                                  game.isFinished ? 'Final' : 
                                  formatNBATime(game.date)}
                            </span>
                        </div>
                        <div class="match-teams nba-teams">
                            <div class="team-row">
                                <div class="nba-team-badge" style="background: ${teamColors[game.awayAbbr] || '#333'}">
                                    ${game.awayAbbr}
                                </div>
                                <span class="team-name">${game.away}</span>
                                <span class="team-score ${game.awayScore > game.homeScore ? 'winning' : ''}">${game.awayScore}</span>
                            </div>
                            <div class="team-row">
                                <div class="nba-team-badge" style="background: ${teamColors[game.homeAbbr] || '#333'}">
                                    ${game.homeAbbr}
                                </div>
                                <span class="team-name">${game.home}</span>
                                <span class="team-score ${game.homeScore > game.awayScore ? 'winning' : ''}">${game.homeScore}</span>
                            </div>
                        </div>
                        <div class="match-footer">
                            <span class="game-date">
                                <i class="fas fa-calendar"></i> ${new Date(game.date).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}
                            </span>
                            <button class="btn btn-sm btn-nba-analyze" onclick="openAIChat()">
                                <i class="fas fa-brain"></i> AI
                            </button>
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function formatNBATime(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ==================== NHL RENDER ====================
function renderNHLMatches(container, matches) {
    if (!matches || matches.length === 0) {
        renderDemoGames(container);
        return;
    }

    // NHL team colors
    const teamColors = {
        'TOR': '#00205B', 'BOS': '#FFB81C', 'MTL': '#AF1E2D', 'DET': '#CE1126',
        'CHI': '#CF0A2C', 'NYR': '#0038A8', 'PHI': '#F74902', 'PIT': '#FCB514',
        'WSH': '#C8102E', 'TBL': '#002868', 'FLA': '#041E42', 'CAR': '#CC0000',
        'CBJ': '#002654', 'NJD': '#CE1126', 'NYI': '#00539B', 'OTT': '#C52032',
        'BUF': '#002654', 'EDM': '#041E42', 'CGY': '#D2001C', 'VAN': '#00205B',
        'WPG': '#041E42', 'MIN': '#154734', 'COL': '#6F263D', 'DAL': '#006847',
        'STL': '#002F87', 'NSH': '#FFB81C', 'ARI': '#8C2633', 'SEA': '#99D9D9',
        'VGK': '#B4975A', 'LAK': '#111111', 'ANA': '#F47A38', 'SJS': '#006D75'
    };

    container.innerHTML = `
        <div class="row g-3">
            ${matches.slice(0, 12).map((game, i) => `
                <div class="col-lg-4 col-md-6">
                    <div class="match-card nhl-card glass-card animate__animated animate__fadeInUp" style="animation-delay: ${i * 0.05}s">
                        <div class="match-header">
                            <div class="league-info">
                                <i class="fas fa-hockey-puck" style="color: #00a0df;"></i>
                                <span class="league-name">NHL</span>
                            </div>
                            <span class="game-status ${game.isLive ? 'live-indicator' : game.isFinished ? 'finished' : 'scheduled'}">
                                ${game.isLive ? `<span class="live-dot"></span> ${game.period} ${game.timeRemaining}` : 
                                  game.isFinished ? (game.overtime ? 'Final/OT' : game.shootout ? 'Final/SO' : 'Final') : 
                                  formatNHLTime(game.startTime)}
                            </span>
                        </div>
                        <div class="match-teams nhl-teams">
                            <div class="team-row">
                                <div class="nhl-team-badge" style="background: ${teamColors[game.awayAbbr] || '#333'}">
                                    ${game.awayAbbr}
                                </div>
                                <span class="team-name">${game.awayCity} ${game.away}</span>
                                <span class="team-score ${game.awayScore > game.homeScore ? 'winning' : ''}">${game.awayScore}</span>
                            </div>
                            <div class="team-row">
                                <div class="nhl-team-badge" style="background: ${teamColors[game.homeAbbr] || '#333'}">
                                    ${game.homeAbbr}
                                </div>
                                <span class="team-name">${game.homeCity} ${game.home}</span>
                                <span class="team-score ${game.homeScore > game.awayScore ? 'winning' : ''}">${game.homeScore}</span>
                            </div>
                        </div>
                        <div class="match-footer">
                            <span class="game-info">
                                ${game.overtime ? '<i class="fas fa-clock"></i> OT' : 
                                  game.shootout ? '<i class="fas fa-bullseye"></i> SO' : 
                                  '<i class="fas fa-hockey-puck"></i> Regular'}
                            </span>
                            <button class="btn btn-sm btn-nhl-analyze" onclick="openAIChat()">
                                <i class="fas fa-brain"></i> AI
                            </button>
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function formatNHLTime(dateStr) {
    if (!dateStr) return '--:--';
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ==================== MMA RENDER ====================
function renderMMAFights(container, fights) {
    if (!fights || fights.length === 0) {
        renderDemoGames(container);
        return;
    }

    container.innerHTML = `
        <div class="row g-3">
            ${fights.slice(0, 12).map((fight, i) => `
                <div class="col-lg-4 col-md-6">
                    <div class="match-card mma-card glass-card animate__animated animate__fadeInUp" style="animation-delay: ${i * 0.05}s">
                        <div class="match-header">
                            <div class="league-info">
                                <i class="fas fa-fist-raised" style="color: #ef4444;"></i>
                                <span class="league-name">${fight.league}</span>
                            </div>
                            <span class="game-status ${fight.isLive ? 'live-indicator' : fight.isPast ? 'finished' : 'scheduled'}">
                                ${fight.isLive ? '<span class="live-dot"></span> LIVE' : 
                                  fight.isPast ? 'Final' : 
                                  formatFightTime(fight.commenceTime)}
                            </span>
                        </div>
                        <div class="match-teams fight-matchup">
                            <div class="fighter-row">
                                <div class="fighter-info">
                                    <i class="fas fa-user-circle fighter-icon"></i>
                                    <span class="fighter-name">${fight.fighter1}</span>
                                </div>
                                <span class="fight-odds">${fight.fighter1Odds > 0 ? fight.fighter1Odds.toFixed(2) : '-'}</span>
                            </div>
                            <div class="vs-divider">VS</div>
                            <div class="fighter-row">
                                <div class="fighter-info">
                                    <i class="fas fa-user-circle fighter-icon"></i>
                                    <span class="fighter-name">${fight.fighter2}</span>
                                </div>
                                <span class="fight-odds">${fight.fighter2Odds > 0 ? fight.fighter2Odds.toFixed(2) : '-'}</span>
                            </div>
                        </div>
                        <div class="match-footer">
                            <span class="bookmaker-count">
                                <i class="fas fa-book"></i> ${fight.bookmakers} bookmakers
                            </span>
                            <button class="btn btn-sm btn-mma-analyze" onclick="openAIChat()">
                                <i class="fas fa-brain"></i> AI
                            </button>
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

// ==================== BOXING RENDER ====================
function renderBoxingFights(container, fights) {
    if (!fights || fights.length === 0) {
        renderDemoGames(container);
        return;
    }

    container.innerHTML = `
        <div class="row g-3">
            ${fights.slice(0, 12).map((fight, i) => `
                <div class="col-lg-4 col-md-6">
                    <div class="match-card boxing-card glass-card animate__animated animate__fadeInUp" style="animation-delay: ${i * 0.05}s">
                        <div class="match-header">
                            <div class="league-info">
                                <i class="fas fa-boxing-glove" style="color: #f59e0b;"></i>
                                <span class="league-name">${fight.league}</span>
                            </div>
                            <span class="game-status ${fight.isLive ? 'live-indicator' : fight.isPast ? 'finished' : 'scheduled'}">
                                ${fight.isLive ? '<span class="live-dot"></span> LIVE' : 
                                  fight.isPast ? 'Final' : 
                                  formatFightTime(fight.commenceTime)}
                            </span>
                        </div>
                        <div class="match-teams fight-matchup">
                            <div class="fighter-row">
                                <div class="fighter-info">
                                    <i class="fas fa-user-circle fighter-icon"></i>
                                    <span class="fighter-name">${fight.fighter1}</span>
                                </div>
                                <span class="fight-odds">${fight.fighter1Odds > 0 ? fight.fighter1Odds.toFixed(2) : '-'}</span>
                            </div>
                            <div class="vs-divider">VS</div>
                            <div class="fighter-row">
                                <div class="fighter-info">
                                    <i class="fas fa-user-circle fighter-icon"></i>
                                    <span class="fighter-name">${fight.fighter2}</span>
                                </div>
                                <span class="fight-odds">${fight.fighter2Odds > 0 ? fight.fighter2Odds.toFixed(2) : '-'}</span>
                            </div>
                        </div>
                        <div class="match-footer">
                            <span class="bookmaker-count">
                                <i class="fas fa-book"></i> ${fight.bookmakers} bookmakers
                            </span>
                            <button class="btn btn-sm btn-boxing-analyze" onclick="openAIChat()">
                                <i class="fas fa-brain"></i> AI
                            </button>
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

function formatFightTime(dateStr) {
    if (!dateStr) return 'TBD';
    const date = new Date(dateStr);
    const now = new Date();
    const diffDays = Math.floor((date - now) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
        return 'Today ' + date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
        return 'Tomorrow';
    } else if (diffDays < 7) {
        return `In ${diffDays} days`;
    }
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function renderHotGames(container, games) {
    if (!games || games.length === 0) {
        renderDemoGames(container);
        return;
    }

    container.innerHTML = games.map(game => `
        <div class="col-lg-4 col-md-6 mb-4">
            <div class="game-card glass-card animate__animated animate__fadeInUp">
                <div class="game-header">
                    <span class="live-badge">
                        <i class="fas fa-circle pulse-dot"></i> LIVE
                    </span>
                    <span class="sport-badge">${game.sport_title || 'Sports'}</span>
                </div>
                <div class="teams-container">
                    <div class="team">
                        <div class="team-logo">
                            <i class="fas fa-shield-alt"></i>
                        </div>
                        <span class="team-name">${game.home_team}</span>
                    </div>
                    <div class="vs-divider">
                        <span class="vs-text">VS</span>
                        <span class="game-time">${formatGameTime(game.commence_time)}</span>
                    </div>
                    <div class="team">
                        <div class="team-logo">
                            <i class="fas fa-shield-alt"></i>
                        </div>
                        <span class="team-name">${game.away_team}</span>
                    </div>
                </div>
                <div class="odds-container">
                    ${renderOdds(game)}
                </div>
                <div class="game-actions">
                    <button class="btn btn-analyze" onclick="analyzeGame('${game.id}')">
                        <i class="fas fa-brain"></i> AI Analysis
                    </button>
                    <button class="btn btn-track" onclick="trackGame('${game.id}')">
                        <i class="fas fa-bell"></i> Track
                    </button>
                </div>
            </div>
        </div>
    `).join('');

    // Trigger animations
    container.querySelectorAll('.game-card').forEach((card, index) => {
        card.style.animationDelay = `${index * 0.1}s`;
    });
}

function renderOdds(game) {
    if (!game.bookmakers || game.bookmakers.length === 0) {
        return '<div class="no-odds">Odds coming soon...</div>';
    }

    const bookmaker = game.bookmakers[0];
    const market = bookmaker.markets?.find(m => m.key === 'h2h');
    
    if (!market || !market.outcomes) {
        return '<div class="no-odds">Odds unavailable</div>';
    }

    return market.outcomes.map(outcome => `
        <div class="odd-item" onclick="selectOdd(this, ${outcome.price})">
            <span class="odd-label">${outcome.name}</span>
            <span class="odd-value">${outcome.price.toFixed(2)}</span>
        </div>
    `).join('');
}

function renderDemoGames(container) {
    const demoGames = [
        { home: 'Real Madrid', away: 'Barcelona', sport: 'Football', odds: [1.95, 3.40, 4.10] },
        { home: 'Lakers', away: 'Warriors', sport: 'Basketball', odds: [1.85, 2.05] },
        { home: 'Man United', away: 'Liverpool', sport: 'Football', odds: [2.80, 3.25, 2.60] },
        { home: 'Celtics', away: 'Heat', sport: 'Basketball', odds: [1.65, 2.35] },
        { home: 'Bayern Munich', away: 'Dortmund', sport: 'Football', odds: [1.55, 4.20, 6.50] },
        { home: 'PSG', away: 'Marseille', sport: 'Football', odds: [1.45, 4.50, 7.00] }
    ];

    container.innerHTML = demoGames.map((game, i) => `
        <div class="col-lg-4 col-md-6 mb-4">
            <div class="game-card glass-card animate__animated animate__fadeInUp" style="animation-delay: ${i * 0.1}s">
                <div class="game-header">
                    <span class="live-badge demo">
                        <i class="fas fa-play-circle"></i> DEMO
                    </span>
                    <span class="sport-badge">${game.sport}</span>
                </div>
                <div class="teams-container">
                    <div class="team">
                        <div class="team-logo"><i class="fas fa-futbol"></i></div>
                        <span class="team-name">${game.home}</span>
                    </div>
                    <div class="vs-divider">
                        <span class="vs-text">VS</span>
                    </div>
                    <div class="team">
                        <div class="team-logo"><i class="fas fa-futbol"></i></div>
                        <span class="team-name">${game.away}</span>
                    </div>
                </div>
                <div class="odds-container">
                    ${game.odds.map((odd, idx) => `
                        <div class="odd-item" onclick="selectOdd(this, ${odd})">
                            <span class="odd-label">${idx === 0 ? '1' : idx === 1 ? 'X' : '2'}</span>
                            <span class="odd-value">${odd.toFixed(2)}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="game-actions">
                    <button class="btn btn-analyze" onclick="openAIChat()">
                        <i class="fas fa-brain"></i> AI Analysis
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

// ==================== AI CHAT ====================
function initAIChat() {
    const chatBtn = document.getElementById('aiChatFab');
    const chatContainer = document.getElementById('aiChatContainer');
    const sendBtn = document.getElementById('sendChatBtn');
    const input = document.getElementById('aiChatInput');

    if (chatBtn) {
        chatBtn.addEventListener('click', toggleAIChat);
    }

    if (sendBtn) {
        sendBtn.addEventListener('click', sendAIMessage);
    }

    if (input) {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendAIMessage();
            }
        });
    }
}

function toggleAIChat() {
    const container = document.getElementById('aiChatContainer');
    if (container) {
        container.classList.toggle('active');
        if (container.classList.contains('active')) {
            document.getElementById('aiChatInput')?.focus();
        }
    }
}
// Export immediately for onclick handlers
window.toggleAIChat = toggleAIChat;

function openAIChat() {
    const container = document.getElementById('aiChatContainer');
    if (container) {
        container.classList.add('active');
        document.getElementById('aiChatInput')?.focus();
    }
}
window.openAIChat = openAIChat;

function closeAIChat() {
    const container = document.getElementById('aiChatContainer');
    if (container) {
        container.classList.remove('active');
    }
}
window.closeAIChat = closeAIChat;

function handleChatKeypress(event) {
    if (event.key === 'Enter') {
        sendAIMessage();
    }
}
window.handleChatKeypress = handleChatKeypress;

function sendQuickPrompt(prompt) {
    const input = document.getElementById('aiChatInput');
    if (input) {
        input.value = prompt;
        sendAIMessage();
    }
}
window.sendQuickPrompt = sendQuickPrompt;

async function sendAIMessage() {
    const input = document.getElementById('aiChatInput');
    const messagesContainer = document.getElementById('aiChatMessages');
    const budgetSelect = document.getElementById('chatBudget');
    const riskSelect = document.getElementById('chatRisk');
    
    if (!input || !messagesContainer) return;
    
    const message = input.value.trim();
    if (!message) return;

    // Get context from dropdowns
    const budget = budgetSelect?.value || '';
    const risk = riskSelect?.value || 'medium';

    // Add user message
    addChatMessage(message, 'user');
    input.value = '';

    // Show typing indicator
    const typingId = showTypingIndicator();

    try {
        const response = await fetch(`${CONFIG.API_BASE}/ai-chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                message,
                context: {
                    budget: budget ? parseInt(budget) : null,
                    risk: risk,
                    games: state.games.slice(0, 5),
                    valueBets: state.valueBets.slice(0, 3)
                }
            })
        });

        removeTypingIndicator(typingId);

        if (!response.ok) throw new Error('AI service unavailable');

        const data = await response.json();
        addChatMessage(data.response || 'I apologize, I could not process that request.', 'ai');
        
    } catch (error) {
        console.error('AI Chat error:', error);
        removeTypingIndicator(typingId);
        addChatMessage('🔧 Connection error. Please make sure the server is running on localhost:3000', 'ai');
    }
}
window.sendAIMessage = sendAIMessage;

function addChatMessage(text, sender) {
    const messagesContainer = document.getElementById('aiChatMessages');
    if (!messagesContainer) return;

    const messageDiv = document.createElement('div');
    messageDiv.className = `ai-message ${sender === 'user' ? 'user' : 'bot'}`;
    
    const avatar = sender === 'ai' || sender === 'bot'
        ? '<div class="message-avatar"><i class="fas fa-robot"></i></div>'
        : '<div class="message-avatar"><i class="fas fa-user"></i></div>';
    
    messageDiv.innerHTML = `
        ${avatar}
        <div class="message-content">
            <div class="message-text">${formatMessageText(text)}</div>
        </div>
    `;

    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    // Store in history
    state.chatHistory.push({ text, sender, time: new Date() });
}

function formatMessageText(text) {
    // Convert markdown-like formatting
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/\n/g, '<br>');
}

function showTypingIndicator() {
    const messagesContainer = document.getElementById('aiChatMessages');
    if (!messagesContainer) return null;

    const id = 'typing-' + Date.now();
    const typingDiv = document.createElement('div');
    typingDiv.id = id;
    typingDiv.className = 'ai-message bot typing';
    typingDiv.innerHTML = `
        <div class="message-avatar"><i class="fas fa-robot"></i></div>
        <div class="message-content">
            <div class="typing-indicator">
                <span></span><span></span><span></span>
            </div>
        </div>
    `;
    
    messagesContainer.appendChild(typingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    return id;
}

function removeTypingIndicator(id) {
    if (id) {
        document.getElementById(id)?.remove();
    }
}

// ==================== VALUE BETS ====================
async function initValueBets() {
    loadValueBets();
}

async function loadValueBets() {
    const container = document.getElementById('value-bets-container');
    if (!container) return;

    try {
        const response = await fetch(`${CONFIG.API_BASE}/value-bets`);
        
        if (!response.ok) throw new Error('Value bets unavailable');
        
        const data = await response.json();
        state.valueBets = data.valueBets || [];
        
        renderValueBets(container, state.valueBets);
    } catch (error) {
        console.error('Value bets error:', error);
        renderDemoValueBets(container);
    }
}

function renderValueBets(container, bets) {
    if (!bets || bets.length === 0) {
        renderDemoValueBets(container);
        return;
    }

    container.innerHTML = bets.map(bet => `
        <div class="col-lg-4 col-md-6 mb-4">
            <div class="value-bet-card glass-card">
                <div class="value-header">
                    <span class="value-badge">
                        <i class="fas fa-fire"></i> +${bet.valuePercent.toFixed(1)}% VALUE
                    </span>
                    <span class="confidence-badge ${getConfidenceClass(bet.confidence)}">
                        ${bet.confidence}% Conf.
                    </span>
                </div>
                <div class="value-match">
                    <h5>${bet.homeTeam} vs ${bet.awayTeam}</h5>
                    <p class="sport-label">${bet.sport}</p>
                </div>
                <div class="value-details">
                    <div class="detail-row">
                        <span>Selection:</span>
                        <strong>${bet.selection}</strong>
                    </div>
                    <div class="detail-row">
                        <span>Odds:</span>
                        <strong class="odds-highlight">${bet.odds.toFixed(2)}</strong>
                    </div>
                    <div class="detail-row">
                        <span>Fair Odds:</span>
                        <strong>${bet.fairOdds.toFixed(2)}</strong>
                    </div>
                </div>
                <button class="btn btn-value-bet" onclick="placeBet('${bet.id}')">
                    <i class="fas fa-bolt"></i> Quick Bet
                </button>
            </div>
        </div>
    `).join('');
}

function renderDemoValueBets(container) {
    const demoBets = [
        { match: 'Arsenal vs Chelsea', selection: 'Arsenal Win', odds: 2.10, fairOdds: 1.85, value: 13.5, confidence: 78, sport: 'Premier League' },
        { match: 'Lakers vs Celtics', selection: 'Over 220.5', odds: 1.95, fairOdds: 1.75, value: 11.4, confidence: 72, sport: 'NBA' },
        { match: 'Djokovic vs Alcaraz', selection: 'Alcaraz +1.5 Sets', odds: 1.75, fairOdds: 1.60, value: 9.4, confidence: 65, sport: 'Tennis' }
    ];

    container.innerHTML = demoBets.map(bet => `
        <div class="col-lg-4 col-md-6 mb-4">
            <div class="value-bet-card glass-card animate__animated animate__fadeInUp">
                <div class="value-header">
                    <span class="value-badge">
                        <i class="fas fa-fire"></i> +${bet.value}% VALUE
                    </span>
                    <span class="confidence-badge ${getConfidenceClass(bet.confidence)}">
                        ${bet.confidence}% Conf.
                    </span>
                </div>
                <div class="value-match">
                    <h5>${bet.match}</h5>
                    <p class="sport-label">${bet.sport}</p>
                </div>
                <div class="value-details">
                    <div class="detail-row">
                        <span>Selection:</span>
                        <strong>${bet.selection}</strong>
                    </div>
                    <div class="detail-row">
                        <span>Odds:</span>
                        <strong class="odds-highlight">${bet.odds.toFixed(2)}</strong>
                    </div>
                    <div class="detail-row">
                        <span>Fair Odds:</span>
                        <strong>${bet.fairOdds.toFixed(2)}</strong>
                    </div>
                </div>
                <button class="btn btn-value-bet" onclick="openAIChat()">
                    <i class="fas fa-bolt"></i> Analyze Bet
                </button>
            </div>
        </div>
    `).join('');
}

function getConfidenceClass(confidence) {
    if (confidence >= 75) return 'high';
    if (confidence >= 50) return 'medium';
    return 'low';
}

// ==================== GAMIFICATION ====================
async function initGamification() {
    await loadLeaderboard();
    await loadUserProfile();
}

async function loadLeaderboard() {
    const container = document.getElementById('leaderboard-container');
    if (!container) return;

    try {
        const response = await fetch(`${CONFIG.API_BASE}/leaderboard`);
        
        if (!response.ok) throw new Error('Leaderboard unavailable');
        
        const data = await response.json();
        state.leaderboard = data.leaderboard || [];
        
        renderLeaderboard(container, state.leaderboard);
    } catch (error) {
        console.error('Leaderboard error:', error);
        renderDemoLeaderboard(container);
    }
}

async function loadUserProfile() {
    try {
        const response = await fetch(`${CONFIG.API_BASE}/user-profile`);
        
        if (!response.ok) throw new Error('Profile unavailable');
        
        const data = await response.json();
        state.userProfile = data.profile;
        
        updateProfileUI(state.userProfile);
    } catch (error) {
        console.error('Profile error:', error);
    }
}

function renderLeaderboard(container, leaders) {
    if (!leaders || leaders.length === 0) {
        renderDemoLeaderboard(container);
        return;
    }

    const leaderboardHTML = leaders.map((user, index) => `
        <div class="leaderboard-item ${index < 3 ? 'top-' + (index + 1) : ''}">
            <div class="rank">
                ${index < 3 ? getRankIcon(index) : index + 1}
            </div>
            <div class="user-info">
                <div class="avatar" style="background: ${getAvatarGradient(index)}">
                    ${user.username.charAt(0).toUpperCase()}
                </div>
                <div class="user-details">
                    <span class="username">${user.username}</span>
                    <span class="user-stats">${user.winStreak} 🔥 | ${user.totalWins} wins</span>
                </div>
            </div>
            <div class="user-points">
                <span class="points">${user.points.toLocaleString()}</span>
                <span class="points-label">pts</span>
            </div>
        </div>
    `).join('');

    container.innerHTML = `
        <div class="leaderboard-list">
            ${leaderboardHTML}
        </div>
    `;
}

function renderDemoLeaderboard(container) {
    const demoLeaders = [
        { username: 'BetMaster99', points: 12500, winStreak: 8, totalWins: 156 },
        { username: 'OddsKing', points: 11200, winStreak: 5, totalWins: 142 },
        { username: 'ValueHunter', points: 10800, winStreak: 6, totalWins: 138 },
        { username: 'SharpBettor', points: 9500, winStreak: 3, totalWins: 125 },
        { username: 'StatsPro', points: 8900, winStreak: 4, totalWins: 118 }
    ];

    renderLeaderboard(container, demoLeaders);
}

function getRankIcon(index) {
    const icons = ['🥇', '🥈', '🥉'];
    return icons[index] || index + 1;
}

function getAvatarGradient(index) {
    const gradients = [
        'linear-gradient(135deg, #FFD700, #FFA500)',
        'linear-gradient(135deg, #C0C0C0, #A0A0A0)',
        'linear-gradient(135deg, #CD7F32, #8B4513)',
        'linear-gradient(135deg, #7C3AED, #5B21B6)',
        'linear-gradient(135deg, #00D4FF, #0099CC)'
    ];
    return gradients[index] || gradients[4];
}

function updateProfileUI(profile) {
    if (!profile) return;

    const profileContainer = document.getElementById('user-profile-card');
    if (!profileContainer) return;

    profileContainer.innerHTML = `
        <div class="profile-header">
            <div class="profile-avatar" style="background: ${getAvatarGradient(0)}">
                ${profile.username.charAt(0).toUpperCase()}
            </div>
            <div class="profile-info">
                <h4>${profile.username}</h4>
                <span class="level-badge">Level ${profile.level}</span>
            </div>
        </div>
        <div class="profile-stats">
            <div class="stat-item">
                <span class="stat-value">${profile.totalBets}</span>
                <span class="stat-label">Total Bets</span>
            </div>
            <div class="stat-item">
                <span class="stat-value">${profile.winRate}%</span>
                <span class="stat-label">Win Rate</span>
            </div>
            <div class="stat-item">
                <span class="stat-value">${profile.winStreak} 🔥</span>
                <span class="stat-label">Streak</span>
            </div>
        </div>
        <div class="profile-badges">
            ${profile.badges?.map(badge => `
                <div class="badge-item" title="${badge.name}">
                    <i class="${badge.icon}"></i>
                </div>
            `).join('') || ''}
        </div>
        <div class="xp-progress">
            <div class="xp-bar" style="width: ${profile.xpProgress}%"></div>
            <span class="xp-text">${profile.xp} / ${profile.xpNeeded} XP</span>
        </div>
    `;
}

// ==================== CALCULATOR ====================
function initCalculator() {
    const stakeInput = document.getElementById('stake');
    const oddsInputs = document.querySelectorAll('.calc-odds');
    
    if (stakeInput) {
        stakeInput.addEventListener('input', calculateReturns);
    }
    
    oddsInputs.forEach(input => {
        input.addEventListener('input', calculateReturns);
    });
}

function calculateReturns() {
    const stake = parseFloat(document.getElementById('stake')?.value) || 0;
    const oddsInputs = document.querySelectorAll('.calc-odds');
    
    let totalOdds = 1;
    let validOdds = 0;
    
    oddsInputs.forEach(input => {
        const odds = parseFloat(input.value);
        if (odds && odds > 1) {
            totalOdds *= odds;
            validOdds++;
        }
    });

    const potentialReturn = validOdds > 0 ? stake * totalOdds : 0;
    const profit = potentialReturn - stake;

    const returnEl = document.getElementById('potential-return');
    const profitEl = document.getElementById('potential-profit');
    const totalOddsEl = document.getElementById('total-odds');

    if (returnEl) returnEl.textContent = `€${potentialReturn.toFixed(2)}`;
    if (profitEl) profitEl.textContent = `€${profit.toFixed(2)}`;
    if (totalOddsEl) totalOddsEl.textContent = totalOdds.toFixed(2);
}

function selectOdd(element, odds) {
    // Visual feedback
    document.querySelectorAll('.odd-item').forEach(el => el.classList.remove('selected'));
    element.classList.add('selected');
    
    // Add to calculator
    const emptyInput = document.querySelector('.calc-odds:not([data-filled="true"])');
    if (emptyInput) {
        emptyInput.value = odds;
        emptyInput.dataset.filled = 'true';
        calculateReturns();
    }

    // Show toast notification
    showToast(`Odds ${odds} added to calculator!`, 'success');
}

// ==================== CHARTS ====================
function initCharts() {
    initPerformanceChart();
    initOddsDistributionChart();
}

function initPerformanceChart() {
    const ctx = document.getElementById('performance-chart');
    if (!ctx || typeof Chart === 'undefined') return;

    new Chart(ctx, {
        type: 'line',
        data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [{
                label: 'Profit/Loss',
                data: [120, 190, 150, 280, 220, 350, 420],
                borderColor: '#FFD700',
                backgroundColor: 'rgba(255, 215, 0, 0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#FFD700',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.1)' },
                    ticks: { color: '#fff' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#fff' }
                }
            }
        }
    });
}

function initOddsDistributionChart() {
    const ctx = document.getElementById('odds-chart');
    if (!ctx || typeof Chart === 'undefined') return;

    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Low (1.2-1.8)', 'Medium (1.8-2.5)', 'High (2.5+)'],
            datasets: [{
                data: [35, 45, 20],
                backgroundColor: ['#00D4FF', '#FFD700', '#FF6B35'],
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#fff', padding: 20 }
                }
            },
            cutout: '70%'
        }
    });
}

// ==================== ANIMATIONS ====================
function initAnimations() {
    // Intersection Observer for scroll animations
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate__animated', 'animate__fadeInUp');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.glass-card, section').forEach(el => {
        observer.observe(el);
    });

    // Counter animations
    document.querySelectorAll('.stat-value[data-count]').forEach(counter => {
        animateCounter(counter);
    });
}

function animateCounter(element) {
    const target = parseInt(element.dataset.count);
    const duration = 2000;
    const step = target / (duration / 16);
    let current = 0;

    const timer = setInterval(() => {
        current += step;
        if (current >= target) {
            element.textContent = target.toLocaleString();
            clearInterval(timer);
        } else {
            element.textContent = Math.floor(current).toLocaleString();
        }
    }, 16);
}

// ==================== UTILITY FUNCTIONS ====================
function showLoading(container) {
    container.innerHTML = `
        <div class="col-12 text-center py-5">
            <div class="loading-spinner">
                <div class="spinner"></div>
                <p class="mt-3">Loading live data...</p>
            </div>
        </div>
    `;
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast-notification ${type}`;
    toast.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => toast.classList.add('show'), 100);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function formatGameTime(timestamp) {
    if (!timestamp) return 'TBD';
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ==================== GAME ACTIONS ====================
function analyzeGame(gameId) {
    const game = state.games.find(g => g.id === gameId);
    if (game) {
        openAIChat();
        const input = document.getElementById('chat-input');
        if (input) {
            input.value = `Analyze this match: ${game.home_team} vs ${game.away_team}. What are the key factors and your prediction?`;
            input.focus();
        }
    } else {
        openAIChat();
    }
}

function trackGame(gameId) {
    showToast('Game tracking enabled! You\'ll receive notifications for updates.', 'success');
    // In real app, this would enable push notifications
}

function placeBet(betId) {
    showToast('Redirecting to betting slip...', 'info');
    // In real app, this would open the betting interface
}

// ==================== EXPORT FOR GLOBAL ACCESS ====================
window.selectOdd = selectOdd;
window.analyzeGame = analyzeGame;
window.trackGame = trackGame;
window.placeBet = placeBet;
window.openAIChat = openAIChat;
window.closeAIChat = closeAIChat;
window.toggleAIChat = toggleAIChat;
window.sendAIMessage = sendAIMessage;
window.sendQuickPrompt = sendQuickPrompt;
window.handleChatKeypress = handleChatKeypress;
window.getPersonalPrediction = getPersonalPrediction;
window.openAffiliateLink = openAffiliateLink;
window.loadValueBets = loadValueBets;

// ==================== SMART PREDICTIONS & WIDGETS ====================
const BOOKMAKERS_DATA = [
    { name: 'OlyBet', bonus: '100% up to 100€', minDeposit: '10€', wagering: '5x', maxPayout: 'No limit', validity: '30 days', type: 'both', logo: 'OB' },
    { name: 'Optibet', bonus: '100% up to 200€', minDeposit: '10€', wagering: '6x', maxPayout: '10,000€', validity: '14 days', type: 'sports', logo: 'OP' },
    { name: '11.lv', bonus: '50% up to 50€', minDeposit: '5€', wagering: '3x', maxPayout: '5,000€', validity: '7 days', type: 'sports', logo: '11' },
    { name: 'Pafbet', bonus: '100% up to 150€', minDeposit: '10€', wagering: '8x', maxPayout: '15,000€', validity: '21 days', type: 'both', logo: 'PB' },
    { name: 'Betsafe', bonus: '100% up to 100€ + 10 FS', minDeposit: '10€', wagering: '5x', maxPayout: '25,000€', validity: '30 days', type: 'both', logo: 'BS' }
];

const AFFILIATE_LINKS = {
    value: 'https://www.olybet.lv/?ref=hotbet',
    upset: 'https://www.optibet.lv/?ref=hotbet', 
    goals: 'https://www.11.lv/?ref=hotbet',
    personal: 'https://www.pafbet.lv/?ref=hotbet',
    spotlight: 'https://www.olybet.lv/?ref=hotbet',
    // Crypto Bookmakers
    stake: 'https://stake.com/?ref=hotbet',
    bcgame: 'https://bc.game/?ref=hotbet',
    cloudbet: 'https://www.cloudbet.com/?ref=hotbet'
};

// Initialize new features on DOM ready
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        initSmartPredictions();
        initBookmakerSection();
        startSpotlightTimer();
    }, 1000);
});

function initSmartPredictions() {
    loadTopValuePicks();
    loadUpsetAlerts();
    loadHighScoringPicks();
}

function loadTopValuePicks() {
    const container = document.getElementById('topValuePicks');
    if (!container) return;

    const picks = [
        { match: 'Real Madrid vs Barcelona', pick: 'Real Madrid', odds: 2.15, value: '+8.5%' },
        { match: 'Arsenal vs Chelsea', pick: 'Over 2.5', odds: 1.85, value: '+6.2%' },
        { match: 'Lakers vs Celtics', pick: 'Lakers -4.5', odds: 1.95, value: '+5.8%' }
    ];

    container.innerHTML = picks.map(p => `
        <div class="pick-item">
            <div>
                <div class="pick-match">${p.pick}</div>
                <div class="pick-match-small">${p.match}</div>
                <div class="pick-value">${p.value} VALUE</div>
            </div>
            <span class="pick-odds">${p.odds.toFixed(2)}</span>
        </div>
    `).join('');
}

function loadUpsetAlerts() {
    const container = document.getElementById('upsetAlerts');
    if (!container) return;

    const upsets = [
        { match: 'Burnley vs Man City', pick: 'Burnley Win', odds: 8.50, reason: 'Home form' },
        { match: 'Lecce vs Inter', pick: 'Lecce Win', odds: 6.75, reason: 'Squad rotation' }
    ];

    container.innerHTML = upsets.map(u => `
        <div class="pick-item">
            <div>
                <div class="pick-match">${u.pick}</div>
                <div class="pick-match-small">${u.match}</div>
                <div class="pick-value">⚡ ${u.reason}</div>
            </div>
            <span class="pick-odds warning">${u.odds.toFixed(2)}</span>
        </div>
    `).join('');
}

function loadHighScoringPicks() {
    const container = document.getElementById('highScoringPicks');
    if (!container) return;

    const picks = [
        { match: 'Dortmund vs Leipzig', pick: 'Over 3.5', odds: 1.90, stats: '4.2 avg' },
        { match: 'PSG vs Monaco', pick: 'Over 2.5', odds: 1.55, stats: '3.8 avg' },
        { match: 'Atalanta vs Roma', pick: 'BTTS', odds: 1.72, stats: '78% BTTS' }
    ];

    container.innerHTML = picks.map(p => `
        <div class="pick-item">
            <div>
                <div class="pick-match">${p.pick}</div>
                <div class="pick-match-small">${p.match}</div>
                <div class="pick-value">📊 ${p.stats}</div>
            </div>
            <span class="pick-odds info">${p.odds.toFixed(2)}</span>
        </div>
    `).join('');
}

// ==================== PERSONALIZED PREDICTION ====================
async function getPersonalPrediction() {
    const teamA = document.getElementById('teamAInput')?.value.trim();
    const teamB = document.getElementById('teamBInput')?.value.trim();
    const resultDiv = document.getElementById('personalPredictionResult');

    if (!teamA || !teamB) {
        showToast('Please enter both teams!', 'error');
        return;
    }

    // Show result section
    if (resultDiv) {
        resultDiv.style.display = 'block';
    }

    // Generate AI-style prediction
    const prediction = generatePrediction(teamA, teamB);
    
    // Update UI
    document.getElementById('predWinner').textContent = prediction.winner;
    document.querySelector('#predWinnerConf .confidence-fill').style.width = prediction.confidence + '%';
    
    const betsList = document.getElementById('predBetsList');
    if (betsList) {
        betsList.innerHTML = prediction.bets.map(b => `<li>✅ ${b}</li>`).join('');
    }

    // Update safety stars
    const safetyContainer = document.getElementById('predSafety');
    if (safetyContainer) {
        safetyContainer.innerHTML = '';
        for (let i = 1; i <= 5; i++) {
            const star = document.createElement('i');
            star.className = i <= prediction.safety ? 'fas fa-star' : 'far fa-star';
            safetyContainer.appendChild(star);
        }
    }

    const safetyTexts = ['Very Low', 'Low', 'Medium', 'High', 'Very High'];
    document.getElementById('predSafetyText').textContent = safetyTexts[prediction.safety - 1] || 'Medium';

    showToast('Prediction generated!', 'success');
}

function generatePrediction(teamA, teamB) {
    // Simple algorithm based on team name analysis (for demo)
    const popularTeams = ['real madrid', 'barcelona', 'bayern', 'man city', 'liverpool', 'psg', 'inter', 'arsenal', 'lakers', 'celtics'];
    
    const teamALower = teamA.toLowerCase();
    const teamBLower = teamB.toLowerCase();
    
    const aIsPopular = popularTeams.some(t => teamALower.includes(t));
    const bIsPopular = popularTeams.some(t => teamBLower.includes(t));
    
    let winner, confidence, safety;
    
    if (aIsPopular && !bIsPopular) {
        winner = teamA;
        confidence = 65 + Math.floor(Math.random() * 20);
        safety = 4;
    } else if (bIsPopular && !aIsPopular) {
        winner = teamB;
        confidence = 65 + Math.floor(Math.random() * 20);
        safety = 4;
    } else {
        // Both popular or both unknown - random with slight home advantage
        winner = Math.random() > 0.45 ? teamA : teamB;
        confidence = 50 + Math.floor(Math.random() * 20);
        safety = 3;
    }

    const bets = [
        `${winner} to win`,
        Math.random() > 0.5 ? 'Over 2.5 goals' : 'Under 2.5 goals',
        Math.random() > 0.4 ? 'BTTS - Yes' : `${winner} clean sheet`
    ];

    return { winner, confidence, safety, bets };
}

// ==================== BOOKMAKER SECTION ====================
function initBookmakerSection() {
    loadBonusTable();
    loadMobileBonusCards();
    rotateSpotlight();
}

function loadBonusTable() {
    const tbody = document.getElementById('bonusTableBody');
    if (!tbody) return;

    tbody.innerHTML = BOOKMAKERS_DATA.map(bm => `
        <tr>
            <td>
                <div class="bookmaker-cell">
                    <div class="bookmaker-logo">${bm.logo}</div>
                    <span class="bookmaker-name">${bm.name}</span>
                </div>
            </td>
            <td><span class="bonus-amount">${bm.bonus}</span></td>
            <td>${bm.minDeposit}</td>
            <td><span class="wagering-badge">${bm.wagering}</span></td>
            <td>${bm.maxPayout}</td>
            <td>${bm.validity}</td>
            <td><span class="type-badge ${bm.type}">${bm.type === 'both' ? 'Sports + Casino' : bm.type === 'sports' ? 'Sports' : 'Casino'}</span></td>
            <td><button class="btn-bonus-cta" onclick="openAffiliateLink('${bm.name.toLowerCase()}')"><i class="fas fa-gift"></i> Claim</button></td>
        </tr>
    `).join('');
}

function loadMobileBonusCards() {
    const container = document.getElementById('mobileBonusCards');
    if (!container) return;

    container.innerHTML = BOOKMAKERS_DATA.map(bm => `
        <div class="mobile-bonus-card">
            <div class="mobile-bonus-header">
                <div class="bookmaker-cell">
                    <div class="bookmaker-logo">${bm.logo}</div>
                    <span class="bookmaker-name">${bm.name}</span>
                </div>
                <span class="mobile-bonus-amount">${bm.bonus.split(' ')[2] || bm.bonus}</span>
            </div>
            <div class="mobile-bonus-details">
                <div class="mobile-detail">
                    <span class="mobile-detail-label">Min. Deposit</span>
                    <span class="mobile-detail-value">${bm.minDeposit}</span>
                </div>
                <div class="mobile-detail">
                    <span class="mobile-detail-label">Wagering</span>
                    <span class="mobile-detail-value">${bm.wagering}</span>
                </div>
            </div>
            <button class="btn-affiliate w-100" onclick="openAffiliateLink('${bm.name.toLowerCase()}')">
                <i class="fas fa-gift"></i> Get Bonus
            </button>
        </div>
    `).join('');
}

function rotateSpotlight() {
    // Rotate bookmaker of the day based on date
    const today = new Date().getDate();
    const spotlightIndex = today % BOOKMAKERS_DATA.length;
    const spotlight = BOOKMAKERS_DATA[spotlightIndex];

    const nameEl = document.getElementById('spotlightName');
    const bonusEl = document.getElementById('spotlightBonus');
    const logoEl = document.getElementById('spotlightLogo');

    if (nameEl) nameEl.textContent = spotlight.name;
    if (bonusEl) bonusEl.textContent = spotlight.bonus;
    if (logoEl) logoEl.innerHTML = `<span style="font-family: Orbitron; font-size: 2rem; font-weight: 800;">${spotlight.logo}</span>`;
}

function startSpotlightTimer() {
    const timerEl = document.getElementById('spotlightTimer');
    if (!timerEl) return;

    function updateTimer() {
        const now = new Date();
        const endOfDay = new Date(now);
        endOfDay.setHours(23, 59, 59, 999);
        
        const diff = endOfDay - now;
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        
        timerEl.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    updateTimer();
    setInterval(updateTimer, 1000);
}

function openAffiliateLink(type) {
    const link = AFFILIATE_LINKS[type] || AFFILIATE_LINKS.spotlight;
    
    // Track click (in real app, send to analytics)
    console.log('Affiliate click:', type);
    
    // Show toast
    showToast('Redirecting to bookmaker...', 'info');
    
    // Open in new tab
    setTimeout(() => {
        window.open(link, '_blank');
    }, 500);
}
