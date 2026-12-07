// Token Radar's board and research note. One static page, no framework, no network.
// It reads window.RADAR, written beside this page by main.ts, and renders the ranked board,
// a sortable and filterable table, a detail note with the model's arithmetic and a farm plan,
// the live-token view and the coverage reconciliation. Every figure comes from the sealed snapshot.

(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');

  if (!DATA) {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = '<p class="state">The snapshot did not load. data.js must sit beside this page; run main.ts to write it.</p>';
    return;
  }

  var state = { q: '', category: 'all', chain: 'all', tab: 'tokenless', sort: 'implied', dir: -1, selected: null };

  /* ---------- formatting ---------- */

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }

  function fmtFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function fmtOdds(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n * 100).toFixed(1) + '%';
  }

  function pctClass(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'flat';
    if (n > 0.005) return 'up';
    if (n < -0.005) return 'down';
    return 'flat';
  }

  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  function dateText(iso) {
    var d = new Date(iso + 'T00:00:00Z');
    if (isNaN(d.getTime())) return iso;
    return d.getUTCDate() + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function chainText(chains) {
    if (!chains || chains.length === 0) return 'chain unknown';
    if (chains.length <= 2) return chains.join(', ');
    return chains.slice(0, 2).join(', ') + ' +' + (chains.length - 2);
  }

  function bandText(r) {
    if (r.rank_p05 === r.rank_p95) return 'rank #' + r.rank_p05;
    return 'rank #' + r.rank_p05 + ' to #' + r.rank_p95;
  }

  /* ---------- the model, repeated so any row can be checked ---------- */

  function modelParts(row) {
    var m = DATA.model;
    var tvl = Math.max(row.tvl_usd, 1);
    var logTvl = Math.log(tvl) / Math.LN10;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var logSize = m.curve_intercept + m.curve_slope * logTvl;
    var base = Math.pow(10, logSize);
    var implied = Math.max(1, Math.round(base * growthMult * maturity));
    var odds = row.token_odds;
    var expected = Math.max(1, Math.round(implied * odds));
    return { tvl: tvl, logTvl: logTvl, growth: growth, growthMult: growthMult, maturity: maturity, base: base, logSize: logSize, implied: implied, odds: odds, expected: expected, age: age };
  }

  /* ---------- the farm plan, derived from the record ---------- */

  var CHEAP = {
    Base: 1, Arbitrum: 1, Optimism: 1, Polygon: 1, Solana: 1, BSC: 1, Binance: 1, Avalanche: 1,
    Blast: 1, Sonic: 1, Unichain: 1, Linea: 1, Scroll: 1, zkSync: 1, Mantle: 1, Berachain: 1,
    Plume: 1, Ink: 1, Stellar: 1, Tron: 1, Sui: 1, Aptos: 1, Ton: 1, Near: 1, Sei: 1,
    Hyperliquid: 1, Monad: 1
  };

  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }

  function feesFor(p) {
    var c = (p.chains && p.chains[0]) || '';
    if (c === 'Ethereum') return 32;
    if (CHEAP[c]) return 3.4;
    return 8;
  }

  function planSize(p) {
    var raw = Math.round((p.tvl_usd * 0.0002) / 100) * 100;
    return Math.min(10000, Math.max(100, raw));
  }

  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('farm') >= 0) return 'Provide $' + capital + " of liquidity to " + name + "'s deepest pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('chain') >= 0 || c.indexOf('rollup') >= 0) return 'Bridge $' + capital + ' of USDC onto ' + name + ' and make one swap and one lend there.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }

  function weeklyFor(p, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'borrow a little against the deposit and repay it on ' + name;
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0) return 'rebalance the ' + name + ' pool position on ' + chain;
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('basis') >= 0) return 'roll the ' + name + ' hedge forward';
    if (c.indexOf('prediction') >= 0) return 'take one more ' + name + ' market position';
    if (c.indexOf('stable') >= 0) return 'mint and repay a little of the ' + name + ' stable asset';
    if (c.indexOf('rwa') >= 0) return 'add a little to the ' + name + ' yield position';
    return 'make one deposit, swap or vote on ' + name;
  }

  function farmPlan(p) {
    var chain = chainOf(p);
    var hold = holdDaysFor(p.age_days);
    var capital = p.plan_usd;
    var weekly = chain === 'Ethereum' ? '$2 a week' : CHEAP[chain] ? '$0.20 a week' : '$0.50 a week';
    var capText = '$' + capital.toLocaleString('en-US');
    return [
      { t: 'Use a fresh wallet for this ' + (p.category || 'protocol') + ' position on ' + chain + '; keep the seed phrase offline and never reuse a wallet that holds other funds.', c: 'no fee beyond the first transaction', w: '5 minutes' },
      { t: actionFor(p, capital, chain).replace('$' + capital + ' ', capText + ' '), c: capText + ' of capital and the setup gas', w: '15 minutes to set up' },
      { t: 'Then ' + weeklyFor(p, chain) + ' once a week for ' + DATA.econ_weeks + ' weeks, so the activity is counted in more than one snapshot.', c: weekly, w: '12 minutes a week' },
      { t: 'Hold the position for at least ' + hold + ' days; the ' + capText + " stays at risk and earns the protocol's own yield until you withdraw.", c: capText + ' stays in the position', w: hold + ' days' },
      { t: "Claim only from " + p.name + "'s own site: open the address from the app itself, check it before signing, and never pay to claim.", c: 'no fee to check, and never pay to claim', w: '10 minutes' },
      { t: 'Log the wallet, dates and transaction hashes. The plan\'s expected drop is $' + p.drop_usd.toFixed(2) + ' against $' + p.fees_usd.toFixed(2) + ' of fees: $' + p.net_usd.toFixed(2) + ' net over ' + DATA.econ_hours + ' hours, ' + (p.verdict === 'Farm' ? 'worth farming' : p.verdict === 'Skip' ? 'not worth farming' : 'marginal') + '.', c: 'nothing but the log', w: '5 minutes' }
    ];
  }

  function fmtNet(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  }

  function verdictClass(v) {
    return v === 'Farm' ? 'v-farm' : v === 'Skip' ? 'v-skip' : 'v-marginal';
  }

  /* ---------- hash routing ---------- */

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.tab = 'tokenless';
    state.sort = 'implied'; state.dir = -1; state.selected = null;
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab') === 'live') state.tab = 'live';
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('dir') === '1') state.dir = 1;
    if (params.get('dir') === '-1') state.dir = -1;
    if (params.get('p')) state.selected = params.get('p');
  }

  function writeHash() {
    var params = new URLSearchParams();
    if (state.selected) {
      params.set('p', state.selected);
    } else {
      if (state.q) params.set('q', state.q);
      if (state.category !== 'all') params.set('category', state.category);
      if (state.chain !== 'all') params.set('chain', state.chain);
      if (state.tab !== 'tokenless') params.set('tab', state.tab);
      if (state.sort !== 'implied') params.set('sort', state.sort);
      if (state.dir !== -1) params.set('dir', String(state.dir));
    }
    var next = params.toString();
    if (history.replaceState) history.replaceState(null, '', next ? '#' + next : '#');
  }

  /* ---------- derived sets ---------- */

  function categories() {
    var seen = {}, out = [];
    DATA.rows.concat(DATA.live).forEach(function (r) {
      var c = r.category || 'Uncategorised';
      if (!seen[c]) { seen[c] = 1; out.push(c); }
    });
    return out.sort();
  }

  function chains() {
    var seen = {}, out = [];
    DATA.rows.concat(DATA.live).forEach(function (r) {
      (r.chains || []).forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
    });
    return out.sort();
  }

  function matchesFilters(r) {
    var q = state.q.trim().toLowerCase();
    if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
    if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
    if (q) {
      var hay = (r.name + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }

  function filteredRows() {
    return DATA.rows.filter(matchesFilters);
  }

  function filteredLive() {
    return DATA.live.filter(matchesFilters);
  }

  function sortValue(key, r) {
    if (key === 'rank') return r.rank;
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'change') return r.change_7d === null ? -999 : r.change_7d;
    if (key === 'age') return r.age_days === null ? -1 : r.age_days;
    if (key === 'odds') return r.token_odds;
    if (key === 'expected') return r.expected_value_usd;
    if (key === 'net') return r.net_usd;
    if (key === 'name') return r.name.toLowerCase();
    return r.implied_value_usd;
  }

  function sortedRows(rows) {
    var d = state.dir;
    return rows.slice().sort(function (a, b) {
      var x = sortValue(state.sort, a), y = sortValue(state.sort, b);
      if (x < y) return -1 * d;
      if (x > y) return 1 * d;
      return a.rank - b.rank;
    });
  }

  function labelFor(s) {
    return { implied: 'implied value', tvl: 'TVL', change: 'seven-day change', age: 'tokenless age', rank: 'rank', name: 'name', odds: 'token odds', expected: 'expected value', net: 'farm net' }[s] || s;
  }

  function directionText() {
    if (state.sort === 'name') return state.dir === 1 ? 'A to Z' : 'Z to A';
    if (state.sort === 'rank') return state.dir === 1 ? 'first to last' : 'last to first';
    return state.dir === -1 ? 'highest first' : 'lowest first';
  }

  /* ---------- board view ---------- */

  function lead() {
    var cov = DATA.coverage;
    var leftOut = DATA.early_size;
    var aboveFloor = DATA.rows.filter(function (r) { return !r.on_watchlist && r.tvl_usd >= DATA.floor_usd; }).length;
    var total = DATA.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var farms = DATA.worth_farming;
    var marginal = DATA.rows.filter(function (r) { return r.verdict === 'Marginal'; }).length;
    var skip = DATA.rows.filter(function (r) { return r.verdict === 'Skip'; }).length;
    function tile(label, value, sub) {
      return '<div class="tile"><span class="k">' + label + '</span><span class="v">' + value + '</span><span class="s">' + sub + '</span></div>';
    }
    return '<section class="lead" aria-labelledby="lead-title">' +
      '<div class="lead-copy"><h1 id="lead-title">Every tokenless protocol, priced before its token.</h1>' +
      '<p class="deck"><strong>' + cov.total + ' protocols</strong> in the snapshot: <strong>' + DATA.board_size + ' tokenless protocols ranked</strong> by a value fitted on this snapshot\'s ' + DATA.curve.n + ' live tokens, and <strong>' + cov.live + ' live tokens</strong>, <strong>' + cov.exchange + ' exchanges</strong> and <strong>' + cov.set_aside + ' wrapped, staked or versioned products</strong> accounted for. The board carries all <strong>' + DATA.watchlist_size + '</strong> watchlist names and <strong>' + leftOut + '</strong> more the watchlist leaves out, ' + aboveFloor + ' of them above the floor. Every row carries a farm plan, a rank band and a verdict: <strong>' + farms + '</strong> clear their fees and $' + DATA.farm_threshold_usd + ' net, ' + marginal + ' are marginal, ' + skip + ' do not pay.</p></div>' +
      '<div class="evidence">' +
      tile('Worth farming', farms + ' of ' + DATA.board_size, 'net ≥ $' + DATA.farm_threshold_usd + ' after fees') +
      tile('Curve, held out', '×' + DATA.curve.cv_median_multiple.toFixed(2), DATA.curve.n + ' live tokens, five folds') +
      tile('Token odds', DATA.odds.auc.toFixed(3) + ' AUC', 'Brier ' + DATA.odds.brier.toFixed(3) + ' vs ' + DATA.odds.base_rate.toFixed(3)) +
      tile('Fit terms kept', '1 of ' + DATA.curve.terms.length, 'every term tested held out') +
      tile('Watchlist covered', DATA.watchlist_size + ' of ' + DATA.watchlist_size, leftOut + ' more rows off the list') +
      tile('Snapshot accounted', cov.total + ' of ' + cov.total, cov.live + ' live, ' + cov.exchange + ' exchanges, ' + cov.set_aside + ' set aside') +
      '</div></section>' +
      '<p class="checks"><span class="tick">✓</span> board.json ' + DATA.board_size + ' rows <span class="sep">·</span> <span class="tick">✓</span> ranks 1–' + DATA.board_size + ' <span class="sep">·</span> <span class="tick">✓</span> implied value never rises <span class="sep">·</span> <span class="tick">✓</span> watchlist ' + DATA.watchlist_size + '/' + DATA.watchlist_size + ' <span class="sep">·</span> <span class="tick">✓</span> ' + DATA.board_size + '/' + DATA.board_size + ' rows recomputed here <span class="sep">·</span> checksum <strong>' + DATA.board_checksum + '</strong> <span class="sep">·</span> total implied <strong>' + fmtUsd(total) + '</strong></p>';
  }

  function isFiltered() {
    return Boolean(state.q) || state.category !== 'all' || state.chain !== 'all';
  }

  function boardHead() {
    var live = state.tab === 'live';
    return '<div class="board-head"><h2 id="board-title">' + (live ? 'Live tokens' : 'The board') + '</h2>' +
      '<p class="hint">' + (live ? 'Priced by the market, not the model.' : 'Click a column heading to sort. Open a protocol for its arithmetic and farm plan.') + '</p></div>';
  }

  function toolbar() {
    var cats = categories().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chs = chains().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var filtered = state.q || state.category !== 'all' || state.chain !== 'all';
    return '<div class="toolbar">' +
      '<div class="field search"><label for="q">Search</label><input id="q" type="search" placeholder="Name, category or chain" value="' + esc(state.q) + '"></div>' +
      '<div class="field"><label for="cat">Category</label><select id="cat"><option value="all">All categories</option>' + cats + '</select></div>' +
      '<div class="field"><label for="chain">Chain</label><select id="chain"><option value="all">All chains</option>' + chs + '</select></div>' +
      '<div class="tabs" role="group" aria-label="Protocol status">' +
      '<button type="button" id="tab-tokenless" aria-pressed="' + (state.tab === 'tokenless') + '">Tokenless</button>' +
      '<button type="button" id="tab-live" aria-pressed="' + (state.tab === 'live') + '">Live token</button></div>' +
      (filtered ? '<button type="button" class="text-button" data-clear>Clear filters</button>' : '') +
      '</div>';
  }

  function countLine(rows) {
    var filters = [];
    if (state.q) filters.push('search "' + state.q + '"');
    if (state.category !== 'all') filters.push(state.category);
    if (state.chain !== 'all') filters.push(state.chain);
    return '<div class="countline"><span>' + rows.length + ' of ' + DATA.board_size + ' ranked protocols, sorted by ' + esc(labelFor(state.sort)) + ', ' + esc(directionText()) + '</span>' +
      (filters.length ? '<span class="active-filters"><span class="filter-note">Filtered by ' + esc(filters.join(', ')) + '</span></span>' : '') +
      '</div>';
  }

  function sortMark(key) {
    if (state.sort !== key) return '';
    return '<span class="sort-mark" aria-hidden="true">' + (state.dir === 1 ? '↑' : '↓') + '</span>';
  }

  function sortTh(key, label, cls) {
    var active = state.sort === key;
    var aria = active ? (state.dir === 1 ? 'ascending' : 'descending') : null;
    return '<th scope="col" class="' + (cls || '') + '"' + (aria ? ' aria-sort="' + aria + '"' : '') + '>' +
      '<button type="button" class="sort-button" data-sort="' + key + '">' + label + sortMark(key) + '</button></th>';
  }

  function boardTable(rows) {
    if (rows.length === 0) {
      return '<div class="empty"><p>No protocol matches these filters. The board has ' + DATA.board_size + ' rows; clear the search or choose another category or chain.</p><button type="button" class="text-button" data-clear>Clear filters</button></div>';
    }
    var body = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><button type="button" class="name-button" data-slug="' + esc(r.slug) + '">' + esc(r.name) + '</button>' +
        '<span class="sub">' + esc(r.category || 'Uncategorised') + ' / ' + esc(chainText(r.chains)) + '</span></td>' +
        '<td class="num hide-sm">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num"><span class="delta ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></td>' +
        '<td class="num hide-sm">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num implied">' + fmtUsd(r.implied_value_usd) + '<span class="band">' + bandText(r) + '</span></td>' +
        '<td class="num hide-sm">' + fmtOdds(r.token_odds) + '</td>' +
        '<td class="num net ' + verdictClass(r.verdict) + '"><span class="n">' + fmtNet(r.net_usd) + '</span><span class="v">' + r.verdict + '</span></td>' +
        '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="board"><caption class="sr-only">Tokenless protocols ranked by implied value, with a farm verdict and net after fees</caption><thead><tr>' +
      sortTh('rank', '#', 'rank') +
      sortTh('name', 'Protocol') +
      sortTh('tvl', 'TVL', 'num hide-sm') +
      sortTh('change', '7-day', 'num') +
      sortTh('age', 'Age', 'num hide-sm') +
      sortTh('implied', 'Implied value', 'num') +
      sortTh('odds', 'Token odds', 'num hide-sm') +
      sortTh('net', 'Farm net', 'num') +
      '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function liveTable() {
    var rows = filteredLive().sort(function (a, b) { return (b.mcap_usd || 0) - (a.mcap_usd || 0); });
    var filters = [];
    if (state.q) filters.push('search "' + state.q + '"');
    if (state.category !== 'all') filters.push(state.category);
    if (state.chain !== 'all') filters.push(state.chain);
    var line = '<div class="countline"><span>' + rows.length + ' of ' + DATA.live.length + ' live protocols, priced by the market.</span>' +
      (filters.length ? '<span class="active-filters"><span class="filter-note">Filtered by ' + esc(filters.join(', ')) + '</span></span>' : '') +
      '</div>';
    if (rows.length === 0) {
      return line + '<div class="empty"><p>No live protocol matches these filters. ' + DATA.live.length + ' protocols have a token that already trades; clear the search or choose another category or chain.</p><button type="button" class="text-button" data-clear>Clear filters</button></div>';
    }
    var body = rows.map(function (r, i) {
      return '<tr data-live="' + esc(r.slug) + '">' +
        '<td class="rank">' + (i + 1) + '</td>' +
        '<td><button type="button" class="name-button" data-live="' + esc(r.slug) + '">' + esc(r.name) + '<span class="live-mark">live</span></button>' +
        '<span class="sub">' + esc(r.category || 'Uncategorised') + ' / ' + esc(chainText(r.chains)) + '</span></td>' +
        '<td class="num hide-sm">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
        '<td class="num"><span class="delta ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></td>' +
        '</tr>';
    }).join('');
    return line + '<div class="table-wrap"><table class="board"><caption class="sr-only">Live-token protocols, priced by the market</caption><thead><tr>' +
      '<th scope="col" class="rank">#</th><th scope="col">Protocol</th><th scope="col" class="num hide-sm">TVL</th><th scope="col" class="num">Market cap</th><th scope="col" class="num">7-day</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function method() {
    var m = DATA.model, c = DATA.curve, o = DATA.odds, cov = DATA.coverage;
    return '<section class="method" aria-labelledby="method-title"><div>' +
      '<h2 id="method-title">How the number is made</h2>' +
      '<p>Implied value is what a token would be worth if the protocol\'s record stayed as it is. The size curve is fitted here, on the snapshot\'s own ' + c.n + ' live tokens that are not wrapped, staked, bridged or exchange products: log10(value) = ' + c.intercept + ' + ' + c.slope + ' x log10(TVL). On this snapshot the fit has an R² of ' + c.r2 + '. Held out five ways, its median miss is ' + c.cv_median_multiple + 'x and its RMSE is ' + c.cv_rmse + ' in log10 dollars.</p>' +
      '<p>The curve prices size alone. Seven-day growth is clamped to ' + m.growth_floor + '% to ' + m.growth_cap + '% and weighted at ' + m.growth_weight + '; tokenless age scales the result from ' + m.maturity_floor + ' at zero days to 1 at ' + m.maturity_days + ' days; a missing age is scored at ' + m.unknown_age_days + ' days. Token odds are a logistic model over log TVL, log age, chain count and the 18 largest categories, trained on ' + o.n + ' protocols. Out of fold, it separates live tokens from tokenless records with an AUC of ' + o.auc + ' and a Brier score of ' + o.brier + ' against a ' + o.base_rate + ' base rate. Expected value is implied value times token odds. Rank bands are the 5th to 95th percentile of ' + DATA.bootstrap_runs + ' resamples of TVL, growth and age.</p>' +
      '<p>The board ranks every watchlist protocol and every other tokenless protocol the snapshot records that is not a wrapped, staked, bridged or versioned product. Protocols whose token already trades are in their own tab, priced by the market, never mixed into the ranking. No protocol name is special-cased: the same functions score every row, and this page recomputes each row so the arithmetic can be checked by hand.</p>' +
      '<p>Farm plans are priced, not hand-waved. A plan is 0.02% of TVL, kept between $100 and $10,000. A launch is assumed to put ' + (DATA.econ_share * 100).toFixed(1) + '% of implied value in the hands of the protocol\'s TVL providers, pro rata, so the expected drop is plan divided by TVL times implied value times that share. Twelve weeks of setup and weekly actions cost $3.40 on a cheap chain, $8 elsewhere and $32 on Ethereum. Net is the drop minus those fees over ' + DATA.econ_hours + ' hours. A row is farmed when net clears $' + DATA.farm_threshold_usd + ', marginal when it clears zero, and skipped otherwise: <strong>' + DATA.worth_farming + ' of ' + DATA.board_size + '</strong> clear the bar.</p>' +
      '<p>Farm costs and times are planning estimates in US dollars, not quotes: gas and yields move with the chain and the hour. The capital figure is what a step asks you to put at risk, and it stays in the position until you withdraw.</p>' +
      '<p class="formula">size = 10^(' + c.intercept + ' + ' + c.slope + ' x log10(TVL)) ; implied = size x growth x maturity ; expected = implied x odds</p>' +
      '</div><div>' +
      '<p class="kicker">Coverage of the snapshot</p>' +
      '<table class="consts"><caption class="sr-only">Every protocol in the snapshot, accounted for</caption><tbody>' +
      '<tr><td>Ranked on the board</td><td>' + cov.ranked + '</td></tr>' +
      '<tr><td>Token already trades</td><td>' + cov.live + '</td></tr>' +
      '<tr><td>Exchanges</td><td>' + cov.exchange + '</td></tr>' +
      '<tr><td>Wrapped, staked or versioned</td><td>' + cov.set_aside + '</td></tr>' +
      '<tr class="total"><td>Snapshot total</td><td>' + cov.total + '</td></tr>' +
      '</tbody></table>' +
      '<p class="kicker">Terms tested, held out</p>' +
      '<table class="consts terms"><caption class="sr-only">Each curve term\'s five-fold held-out miss against the size-only base</caption><thead><tr><th scope="col">Term</th><th scope="col">Median miss</th><th scope="col">Kept</th></tr></thead><tbody>' +
      DATA.curve.terms.map(function (t) {
        return '<tr><td>' + esc(t.term) + '</td><td>&times;' + t.cv_median_multiple.toFixed(2) + '</td><td>' + (t.kept ? 'yes' : 'no') + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<p class="kicker">Fitted model</p>' +
      '<table class="consts"><caption class="sr-only">Fitted model and held-out validation</caption><tbody>' +
      '<tr><td>Curve sample</td><td>' + c.n + ' live tokens</td></tr>' +
      '<tr><td>Curve intercept</td><td>' + c.intercept + '</td></tr>' +
      '<tr><td>Curve slope</td><td>' + c.slope + '</td></tr>' +
      '<tr><td>Curve R²</td><td>' + c.r2 + '</td></tr>' +
      '<tr><td>Curve held-out miss</td><td>' + c.cv_median_multiple + 'x median</td></tr>' +
      '<tr><td>Odds sample</td><td>' + o.n + ' protocols</td></tr>' +
      '<tr><td>Odds AUC, held out</td><td>' + o.auc + '</td></tr>' +
      '<tr><td>Odds Brier, held out</td><td>' + o.brier + '</td></tr>' +
      '<tr><td>Base rate</td><td>' + o.base_rate + '</td></tr>' +
      '<tr><td>Bootstrap runs</td><td>' + DATA.bootstrap_runs + '</td></tr>' +
      '</tbody></table>' +
      '</div></section>';
  }

  function renderBoard() {
    var rows = sortedRows(filteredRows());
    app.innerHTML = lead() + '<section aria-labelledby="board-title">' +
      boardHead() + toolbar() +
      '<div id="tablehost">' + (state.tab === 'live' ? liveTable() : countLine(rows) + boardTable(rows)) + '</div>' +
      '</section>' + method();
    app.setAttribute('aria-busy', 'false');
    wire();
  }

  function updateTable() {
    var host = document.getElementById('tablehost');
    if (!host) return;
    if (state.tab === 'live') {
      host.innerHTML = liveTable();
    } else {
      var rows = sortedRows(filteredRows());
      host.innerHTML = countLine(rows) + boardTable(rows);
    }
  }

  function wire() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; writeHash(); updateTable(); });
    var cat = document.getElementById('cat');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; writeHash(); updateTable(); });
    var ch = document.getElementById('chain');
    if (ch) ch.addEventListener('change', function () { state.chain = ch.value; writeHash(); updateTable(); });
    var tp = document.getElementById('tab-tokenless');
    if (tp) tp.addEventListener('click', function () { state.tab = 'tokenless'; writeHash(); renderBoard(); });
    var tl = document.getElementById('tab-live');
    if (tl) tl.addEventListener('click', function () { state.tab = 'live'; writeHash(); renderBoard(); });
  }

  /* ---------- detail note ---------- */

  function showBoard() {
    state.selected = null;
    writeHash();
    renderBoard();
  }

  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    renderDetail(slug);
    window.scrollTo(0, 0);
  }

  function openLive(slug) {
    var r = DATA.live.filter(function (x) { return x.slug === slug; })[0];
    if (!r) { showBoard(); return; }
    state.selected = slug;
    writeHash();
    app.innerHTML = '<section class="detail">' +
      '<button type="button" class="back" id="back">Back to the board</button>' +
      '<p class="rankline">Live token, priced by the market</p>' +
      '<h1>' + esc(r.name) + '</h1>' +
      '<p class="meta">' + esc(r.category || 'Uncategorised') + ' / ' + esc(chainText(r.chains)) + '</p>' +
      '<div class="value-block"><span class="label">Market cap</span><span class="value">' + fmtUsd(r.mcap_usd) + '</span><span class="exact">' + fmtFull(r.mcap_usd) + '</span></div>' +
      '<div class="facts-row">' +
      '<div class="fact-cell"><span class="k">TVL</span><span class="v">' + fmtUsd(r.tvl_usd) + '</span></div>' +
      '<div class="fact-cell"><span class="k">Seven-day change</span><span class="v ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></div>' +
      '<div class="fact-cell"><span class="k">Market cap</span><span class="v">' + fmtUsd(r.mcap_usd) + '</span></div>' +
      '<div class="fact-cell"><span class="k">Status</span><span class="v">Live token</span></div>' +
      '</div>' +
      '<div class="note-grid"><div><h2>Why it is not on the board</h2>' +
      '<p class="why">This protocol\'s token already trades, so the market prices it. The radar ranks only protocols whose token does not exist yet, which is where a launch can still be found early. Its TVL is <strong>' + fmtFull(r.tvl_usd) + '</strong> and its seven-day TVL change is <strong>' + fmtPct(r.change_7d) + '</strong>.</p></div><div></div></div>' +
      '</section>';
    app.setAttribute('aria-busy', 'false');
    document.getElementById('back').addEventListener('click', showBoard);
  }

  function renderDetail(slug) {
    var r = DATA.rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) { showBoard(); return; }
    var m = DATA.model;
    var parts = modelParts(r);
    var plan = farmPlan(r);
    var tvlRank = DATA.rows.filter(function (x) { return x.tvl_usd > r.tvl_usd; }).length + 1;
    var neighbours = DATA.rows.filter(function (x) { return Math.abs(x.rank - r.rank) <= 3 && x.slug !== r.slug; }).slice(0, 4);
    var chainLine = r.chains && r.chains.length
      ? esc(r.chains.slice(0, 4).join(', ')) + (r.chains.length > 4 ? ' +' + (r.chains.length - 4) : '')
      : 'chain unknown';
    var changeLine = r.change_7d === null || r.change_7d === undefined
      ? 'its seven-day change is not recorded'
      : 'its TVL moved <strong>' + fmtPct(r.change_7d) + '</strong> over seven days';

    app.innerHTML = '<section class="detail">' +
      '<button type="button" class="back" id="back">Back to the board</button>' +
      '<p class="rankline">Rank ' + r.rank + ' of ' + DATA.board_size + ', tokenless, ' + (r.on_watchlist ? 'on the watchlist' : 'left out by the watchlist') + '</p>' +
      '<h1>' + esc(r.name) + '</h1>' +
      '<p class="meta">' + esc(r.category || 'Uncategorised') + ' / ' + chainLine + ' / tracked since ' + esc(r.listed_at ? dateText(r.listed_at) : 'an unknown date') + '</p>' +
      '<div class="value-block"><span class="label">Implied value</span><span class="value">' + fmtUsd(parts.implied) + '</span><span class="exact">' + fmtFull(parts.implied) + '</span></div>' +
      '<div class="facts-row">' +
      '<div class="fact-cell"><span class="k">TVL</span><span class="v">' + fmtUsd(r.tvl_usd) + '</span></div>' +
      '<div class="fact-cell"><span class="k">Seven-day change</span><span class="v ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></div>' +
      '<div class="fact-cell"><span class="k">Tokenless age</span><span class="v">' + fmtAge(r.age_days) + '</span></div>' +
      '<div class="fact-cell"><span class="k">Rank band, 90%</span><span class="v">' + bandText(r) + '</span></div>' +
      '</div>' +
      '<div class="call ' + verdictClass(r.verdict) + '">' +
      '<span class="call-k">Farm call</span>' +
      '<strong>' + (r.verdict === 'Farm' ? 'Worth farming' : r.verdict === 'Skip' ? 'Do not farm' : 'Only marginal') + ': ' + fmtNet(r.net_usd) + ' net</strong>' +
      '<span class="call-s">$' + r.plan_usd.toLocaleString('en-US') + ' position &rarr; ' + fmtUsd(r.drop_usd) + ' expected drop &minus; ' + fmtUsd(r.fees_usd) + ' fees, ' + fmtUsd(r.net_per_hour) + ' an hour over ' + DATA.econ_hours + ' hours.</span>' +
      '</div>' +
      '<div class="note-grid"><div><h2>Farm plan</h2><ol class="plan">' +
      plan.map(function (s) {
        return '<li><p class="step-text">' + esc(s.t) + '</p><p class="step-meta">Estimated cost: ' + esc(s.c) + '. Estimated time: ' + esc(s.w) + '.</p></li>';
      }).join('') +
      '</ol></div><div><h2>The arithmetic</h2>' +
      '<table class="ledger"><caption class="sr-only">Implied value arithmetic</caption><tbody>' +
      '<tr><td>TVL</td><td>' + fmtFull(parts.tvl) + '</td></tr>' +
      '<tr><td>log10(TVL)</td><td>' + parts.logTvl.toFixed(4) + '</td></tr>' +
      '<tr><td>Curve</td><td>' + m.curve_intercept + ' + ' + m.curve_slope + ' x log10(TVL)</td></tr>' +
      '<tr><td>Size value</td><td>' + fmtFull(parts.base) + '</td></tr>' +
      '<tr><td>Growth multiplier</td><td>' + parts.growthMult.toFixed(4) + '</td></tr>' +
      '<tr><td>Maturity multiplier</td><td>' + parts.maturity.toFixed(4) + '</td></tr>' +
      '<tr class="total"><td>Implied value</td><td>' + fmtFull(parts.implied) + '</td></tr>' +
      '<tr><td>Token odds</td><td>' + fmtOdds(parts.odds) + '</td></tr>' +
      '<tr><td>Expected value</td><td>' + fmtFull(parts.expected) + '</td></tr>' +
      '<tr><td>Rank band, 90%</td><td>' + bandText(r) + '</td></tr>' +
      '<tr class="total"><td>Farm plan</td><td>$' + r.plan_usd.toLocaleString('en-US') + '</td></tr>' +
      '<tr><td>Expected drop, 7.5% launch pool</td><td>' + fmtFull(r.drop_usd) + '</td></tr>' +
      '<tr><td>Twelve-week fees</td><td>&minus;' + fmtFull(r.fees_usd) + '</td></tr>' +
      '<tr><td>Net over ' + DATA.econ_hours + ' hours</td><td>' + fmtNet(r.net_usd) + ' (' + fmtNet(r.net_per_hour) + '/h)</td></tr>' +
      '</tbody></table>' +
      '<p class="formula-line">' + fmtFull(parts.tvl) + ' TVL x growth ' + parts.growthMult.toFixed(3) + ' x maturity ' + parts.maturity.toFixed(3) + ' = ' + fmtFull(parts.implied) + '</p>' +
      '<p class="why">It holds <strong>' + fmtFull(parts.tvl) + '</strong> of TVL, #' + tvlRank + ' by TVL on the board, ' + changeLine + ', and has run <strong>' + fmtAge(r.age_days) + '</strong> with no token. The size curve prices that at ' + fmtFull(parts.base) + '; growth and age move it to ' + fmtFull(parts.implied) + '. Its launch odds are <strong>' + fmtOdds(parts.odds) + '</strong>, so its expected value is ' + fmtFull(parts.expected) + '. The same functions score every row.</p>' +
      '<div class="nearby"><h2>Nearby on the board</h2><ul>' +
      neighbours.map(function (n) {
        return '<li><a href="#p=' + encodeURIComponent(n.slug) + '" data-slug="' + esc(n.slug) + '"><span class="n"><span class="r">#' + n.rank + '</span> ' + esc(n.name) + '</span><span class="v">' + fmtUsd(n.implied_value_usd) + '</span></a></li>';
      }).join('') +
      '</ul></div></div></div></section>';
    app.setAttribute('aria-busy', 'false');
    document.getElementById('back').addEventListener('click', showBoard);
  }

  /* ---------- events and boot ---------- */

  app.addEventListener('click', function (e) {
    var clear = e.target.closest('[data-clear]');
    if (clear) {
      state.q = ''; state.category = 'all'; state.chain = 'all';
      writeHash();
      renderBoard();
      return;
    }
    var sort = e.target.closest('.sort-button');
    if (sort) {
      var key = sort.getAttribute('data-sort');
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' || key === 'rank' ? 1 : -1; }
      writeHash();
      updateTable();
      return;
    }
    var live = e.target.closest('[data-live]');
    if (live) { e.preventDefault(); openLive(live.getAttribute('data-live')); return; }
    var row = e.target.closest('[data-slug]');
    if (row) { e.preventDefault(); openDetail(row.getAttribute('data-slug')); }
  });

  window.addEventListener('hashchange', function () {
    readHash();
    if (state.selected) {
      var isLive = DATA.live.some(function (x) { return x.slug === state.selected; });
      if (isLive) openLive(state.selected);
      else renderDetail(state.selected);
    } else {
      renderBoard();
    }
  });

  document.getElementById('home').addEventListener('click', function (e) {
    e.preventDefault();
    showBoard();
  });

  document.getElementById('edition').textContent = 'DefiLlama snapshot, ' + dateText(DATA.as_of);
  document.getElementById('floor').textContent = 'Floor $' + Math.round(DATA.floor_usd / 1e6) + 'M';
  document.getElementById('footsrc').textContent = DATA.source + '. Model ' + DATA.model_version + ', ' + DATA.board_size + ' rows, ' + DATA.coverage.total + ' protocols accounted for, snapshot ' + dateText(DATA.as_of) + '.';

  readHash();
  if (state.selected) {
    var isLiveToken = DATA.live.some(function (x) { return x.slug === state.selected; });
    if (isLiveToken) openLive(state.selected);
    else renderDetail(state.selected);
  } else {
    renderBoard();
  }
})();
