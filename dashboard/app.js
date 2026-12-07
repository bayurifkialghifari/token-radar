// Token Radar's dashboard: one static page, no framework, no network. It reads window.RADAR
// (written beside dashboard/ by main.ts) and renders the ranked board, a sortable and filterable
// table, a per-protocol detail view with the model's own arithmetic, and the farm plan for each
// protocol. Every number shown comes from the sealed snapshot; the page computes nothing it cannot
// show.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) {
    var app0 = document.getElementById('app');
    if (app0) app0.innerHTML = '<p style="padding:40px;color:#93a6c2">No radar data: data.js was not written beside the dashboard.</p>';
    return;
  }

  var app = document.getElementById('app');
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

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
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function initials(name) {
    var parts = String(name || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  function chainText(chains) {
    if (!chains || chains.length === 0) return 'chain unknown';
    if (chains.length <= 2) return chains.join(' · ');
    return chains.slice(0, 2).join(' · ') + ' +' + (chains.length - 2);
  }

  /* ---------- the model, repeated in the page so a reader can check any row ---------- */
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity));
  }

  /* ---------- the farm plan: category, chains, TVL and age decide every step ---------- */
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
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
  function farmPlan(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = capital >= 150 ? 8 : 4;
    return [
      { t: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', c: 'under $3 of gas for the first transaction', w: '5 minutes' },
      { t: actionFor(p, capital, chain), c: '$' + capital + ' of capital and about $' + gas + ' of gas', w: '15 minutes to set up' },
      { t: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', c: 'about $2 of gas a week', w: '10 minutes a week' },
      { t: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', c: 'the $' + capital + ' stays in the position', w: hold + ' days' },
      { t: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", c: 'no fee to check, and never pay to claim', w: '10 minutes' },
      { t: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', c: 'nothing but the log', w: '5 minutes' }
    ];
  }

  /* ---------- hash routing ---------- */
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.tab = 'pre-token';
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
    if (state.selected) params.set('p', state.selected);
    else {
      if (state.q) params.set('q', state.q);
      if (state.category !== 'all') params.set('category', state.category);
      if (state.chain !== 'all') params.set('chain', state.chain);
      if (state.tab !== 'pre-token') params.set('tab', state.tab);
      if (state.sort !== 'implied') params.set('sort', state.sort);
      if (state.dir !== -1) params.set('dir', String(state.dir));
    }
    var next = params.toString();
    if (history.replaceState) history.replaceState(null, '', next ? '#' + next : '#');
  }

  /* ---------- derived sets ---------- */
  function categories() {
    var seen = {}, out = [];
    DATA.rows.forEach(function (r) {
      var c = r.category || 'Uncategorised';
      if (!seen[c]) { seen[c] = 1; out.push(c); }
    });
    return out.sort();
  }
  function chains() {
    var seen = {}, out = [];
    DATA.rows.forEach(function (r) {
      (r.chains || []).forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
    });
    return out.sort();
  }
  function maxImplied() {
    return DATA.rows.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q) {
        var hay = (r.name + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function sortedRows(rows) {
    var s = state.sort, d = state.dir;
    var val = {
      rank: function (r) { return r.rank; },
      implied: function (r) { return r.implied_value_usd; },
      tvl: function (r) { return r.tvl_usd; },
      change: function (r) { return r.change_7d === null ? -999 : r.change_7d; },
      age: function (r) { return r.age_days === null ? -1 : r.age_days; },
      name: function (r) { return r.name.toLowerCase(); }
    }[s] || function (r) { return r.implied_value_usd; };
    return rows.slice().sort(function (a, b) {
      var x = val(a), y = val(b);
      if (x < y) return -1 * d;
      if (x > y) return 1 * d;
      return a.rank - b.rank;
    });
  }

  /* ---------- shared pieces ---------- */
  function kpis() {
    return '<section class="kpis" aria-label="Snapshot totals">' +
      '<div class="kpi accent"><span class="n">' + DATA.board_size + '</span><span class="k">protocols ranked</span></div>' +
      '<div class="kpi"><span class="n">' + DATA.watchlist_size + '</span><span class="k">on the watchlist</span></div>' +
      '<div class="kpi"><span class="n">' + DATA.early_size + '</span><span class="k">below the floor, found early</span></div>' +
      '<div class="kpi"><span class="n">' + DATA.live_size + '<small>live</small></span><span class="k">token already trades</span></div>' +
      '</section>';
  }
  function primes() {
    var top = DATA.rows.slice(0, 3);
    var max = top.length ? top[0].implied_value_usd : 1;
    var cards = top.map(function (r, i) {
      var w = Math.max(4, Math.round((r.implied_value_usd / max) * 100));
      return '<button class="prime" data-slug="' + esc(r.slug) + '" aria-label="Open ' + esc(r.name) + '">' +
        '<span class="prank">' + (i + 1) + '</span>' +
        '<div class="ptag">' + (i === 0 ? 'Prime target' : 'Watch closely') + '</div>' +
        '<div class="pname">' + esc(r.name) + '</div>' +
        '<div class="pcat">' + esc(r.category || 'Uncategorised') + ' · ' + esc(chainText(r.chains)) + '</div>' +
        '<div class="pval">' + fmtUsd(r.implied_value_usd) + '<small>IMPLIED VALUE</small></div>' +
        '<div class="pbar"><i style="width:' + w + '%"></i></div>' +
        '<div class="prow"><span>TVL <b>' + fmtUsd(r.tvl_usd) + '</b></span><span class="' + pctClass(r.change_7d) + '">7d <b>' + fmtPct(r.change_7d) + '</b></span><span>age <b>' + fmtAge(r.age_days) + '</b></span></div>' +
        '</button>';
    }).join('');
    return '<section aria-label="Prime targets"><div class="sect"><h2>Prime targets</h2><span class="hint">the three highest implied values</span></div><div class="primes">' + cards + '</div></section>';
  }
  function controls() {
    var cats = categories().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chs = chains().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var sortOpts = [['implied', 'Implied value'], ['tvl', 'TVL'], ['change', '7-day change'], ['age', 'Tokenless age'], ['rank', 'Rank'], ['name', 'Name']].map(function (o) {
      return '<option value="' + o[0] + '"' + (state.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
    return '<div class="controls">' +
      '<div class="search"><input id="q" type="search" placeholder="Search protocol, category or chain" value="' + esc(state.q) + '" aria-label="Search"></div>' +
      '<div class="ctl"><label for="cat">Category</label><select id="cat"><option value="all">All categories</option>' + cats + '</select></div>' +
      '<div class="ctl"><label for="chain">Chain</label><select id="chain"><option value="all">All chains</option>' + chs + '</select></div>' +
      '<div class="ctl"><label for="sort">Sort</label><select id="sort">' + sortOpts + '</select></div>' +
      '<button class="sortdir" id="dir" title="Reverse the order" aria-label="Reverse the order">' + (state.dir === -1 ? '↓' : '↑') + '</button>' +
      '<div class="tabs" role="group" aria-label="View"><button id="tab-pre" aria-pressed="' + (state.tab === 'pre-token') + '">Pre-token</button><button id="tab-live" aria-pressed="' + (state.tab === 'live') + '">Live token</button></div>' +
      '</div>';
  }
  function countLine(rows) {
    var chips = '';
    if (state.q) chips += '<span class="chip">“' + esc(state.q) + '”<button data-clear="q" aria-label="Clear search">×</button></span>';
    if (state.category !== 'all') chips += '<span class="chip">' + esc(state.category) + '<button data-clear="category" aria-label="Clear category">×</button></span>';
    if (state.chain !== 'all') chips += '<span class="chip">' + esc(state.chain) + '<button data-clear="chain" aria-label="Clear chain">×</button></span>';
    return '<div class="countline"><span>' + rows.length + ' of ' + DATA.board_size + ' protocols · sorted by ' + esc(labelFor(state.sort)) + '</span><span class="chips">' + chips + '</span></div>';
  }
  function labelFor(s) {
    return { implied: 'implied value', tvl: 'TVL', change: '7-day change', age: 'tokenless age', rank: 'rank', name: 'name' }[s] || s;
  }
  function boardTable(rows) {
    var max = maxImplied();
    if (rows.length === 0) return '<div class="boardwrap"><div class="empty">No protocol matches these filters. Clear one to widen the radar.</div></div>';
    var body = rows.map(function (r) {
      var w = Math.max(3, Math.round((r.implied_value_usd / max) * 100));
      return '<tr tabindex="0" data-slug="' + esc(r.slug) + '" aria-label="Open ' + esc(r.name) + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><div class="pcell"><span class="pavatar">' + esc(initials(r.name)) + '</span><div class="pinfo"><div class="nm">' + esc(r.name) + '</div><div class="sub">' + esc(r.category || 'Uncategorised') + '<span class="dot">·</span>' + esc(chainText(r.chains)) + '</div></div></div></td>' +
        '<td class="num hide-sm">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num"><span class="delta ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></td>' +
        '<td class="num hide-sm">' + fmtAge(r.age_days) + '</td>' +
        '<td class="implied"><div class="implwrap"><span class="v">' + fmtUsd(r.implied_value_usd) + '</span><span class="track"><i style="width:' + w + '%"></i></span></div></td>' +
        '<td><span class="go" aria-hidden="true">›</span></td>' +
        '</tr>';
    }).join('');
    return '<div class="boardwrap"><table class="board"><thead><tr>' +
      '<th data-sort="rank" class="num">#</th>' +
      '<th data-sort="name">Protocol</th>' +
      '<th data-sort="tvl" class="num hide-sm">TVL</th>' +
      '<th data-sort="change" class="num">7-day</th>' +
      '<th data-sort="age" class="num hide-sm">Age</th>' +
      '<th data-sort="implied" class="num">Implied value</th>' +
      '<th></th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  function liveTable() {
    var rows = DATA.live.slice().sort(function (a, b) { return (b.mcap_usd || 0) - (a.mcap_usd || 0); });
    var body = rows.map(function (r, i) {
      return '<tr tabindex="0" data-live="' + esc(r.slug) + '">' +
        '<td class="rank">' + (i + 1) + '</td>' +
        '<td><div class="pcell"><span class="pavatar" style="color:#a78bfa;background:rgba(167,139,250,.09);border-color:rgba(167,139,250,.22)">' + esc(initials(r.name)) + '</span><div class="pinfo"><div class="nm">' + esc(r.name) + '<span class="livebadge">live</span></div><div class="sub">' + esc(r.category || 'Uncategorised') + '<span class="dot">·</span>' + esc(chainText(r.chains)) + '</div></div></div></td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
        '<td class="num"><span class="delta ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</span></td>' +
        '<td></td></tr>';
    }).join('');
    return '<div class="countline"><span>' + rows.length + ' protocols whose token already trades · priced by the market, not the model</span></div>' +
      '<div class="boardwrap"><table class="board"><thead><tr><th class="num">#</th><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7-day</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  function method() {
    var m = DATA.model;
    return '<details class="method"><summary>The model, stated in full</summary><div class="grid">' +
      '<div><p>Implied value is derived from the snapshot\'s own figures, never from a list of names: the protocol\'s TVL, its seven-day growth, and how long it has run with no token.</p>' +
      '<p><code>implied = TVL × ' + m.base_multiple + ' × growth × maturity</code><br>' +
      '<code>growth = 1 + clamp(7d, ' + m.growth_floor + ', ' + m.growth_cap + ')% × ' + m.growth_weight + '</code><br>' +
      '<code>maturity = ' + m.maturity_floor + ' + min(age, ' + m.maturity_days + ') / ' + m.maturity_days + ' × ' + m.maturity_range + '</code></p>' +
      '<p>The board covers every watchlist protocol and adds the ' + DATA.early_size + ' largest pre-token protocols below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor. Protocols whose token already trades sit in their own view and are never scored.</p></div>' +
      '<div class="consts">' +
      '<span>base multiple <b>' + m.base_multiple + '</b></span><span>growth weight <b>' + m.growth_weight + '</b></span>' +
      '<span>growth floor <b>' + m.growth_floor + '%</b></span><span>growth cap <b>' + m.growth_cap + '%</b></span>' +
      '<span>maturity floor <b>' + m.maturity_floor + '</b></span><span>maturity range <b>' + m.maturity_range + '</b></span>' +
      '<span>maturity days <b>' + m.maturity_days + '</b></span><span>unknown age <b>' + m.unknown_age_days + 'd</b></span>' +
      '</div></div></details>';
  }

  /* ---------- board view ---------- */
  function renderBoard() {
    app.innerHTML = '<section class="hero"><div><p class="eyebrow">Pre-token intelligence</p>' +
      '<h1>The next token <em>launches</em> here.</h1>' +
      '<p class="lede"><strong>' + DATA.board_size + ' protocols</strong> ranked by an implied value derived from TVL, seven-day growth and tokenless age. <strong>' + DATA.watchlist_size + '</strong> clear the house watchlist; <strong>' + DATA.early_size + '</strong> more are found below the floor. Every row carries a farm plan with its cost and its time.</p></div>' +
      '<div class="dial" aria-hidden="true"><span class="ring r1"></span><span class="ring r2"></span><span class="ring r3"></span><span class="ring r4"></span><span class="cross"></span><span class="cross2"></span><span class="sweep"></span><span class="blip b1"></span><span class="blip b2"></span><span class="blip b3"></span><span class="hub"></span><span class="cap">scanning ' + DATA.board_size + ' protocols</span></div></section>' +
      kpis() + primes() +
      '<section aria-label="The board"><div class="sect"><h2>The board</h2><span class="hint">click any row for the model and the farm plan</span></div>' +
      controls() + '<div id="tablehost">' + (state.tab === 'live' ? liveTable() : countLine(sortedRows(filteredRows())) + boardTable(sortedRows(filteredRows()))) + '</div></section>' +
      method();
    app.setAttribute('aria-busy', 'false');
    wireBoard();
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
    wireTable();
  }

  function wireBoard() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; writeHash(); updateTable(); });
    var cat = document.getElementById('cat');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; writeHash(); updateTable(); });
    var ch = document.getElementById('chain');
    if (ch) ch.addEventListener('change', function () { state.chain = ch.value; writeHash(); updateTable(); });
    var sort = document.getElementById('sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; writeHash(); updateTable(); });
    var dir = document.getElementById('dir');
    if (dir) dir.addEventListener('click', function () { state.dir = -state.dir; writeHash(); updateTable(); dir.textContent = state.dir === -1 ? '↓' : '↑'; });
    var tp = document.getElementById('tab-pre');
    if (tp) tp.addEventListener('click', function () { state.tab = 'pre-token'; writeHash(); renderBoard(); });
    var tl = document.getElementById('tab-live');
    if (tl) tl.addEventListener('click', function () { state.tab = 'live'; writeHash(); renderBoard(); });
    app.addEventListener('click', function (e) {
      var clear = e.target.closest ? e.target.closest('[data-clear]') : null;
      if (clear) {
        var k = clear.getAttribute('data-clear');
        if (k === 'q') state.q = '';
        if (k === 'category') state.category = 'all';
        if (k === 'chain') state.chain = 'all';
        writeHash(); renderBoard(); return;
      }
      var prime = e.target.closest ? e.target.closest('.prime') : null;
      if (prime) { openDetail(prime.getAttribute('data-slug')); return; }
      var live = e.target.closest ? e.target.closest('tr[data-live]') : null;
      if (live) { openLive(live.getAttribute('data-live')); return; }
      var row = e.target.closest ? e.target.closest('tr[data-slug]') : null;
      if (row) openDetail(row.getAttribute('data-slug'));
    });
    app.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var t = e.target;
      if (t && (t.matches('tr[data-slug]') || t.matches('tr[data-live]'))) {
        e.preventDefault();
        if (t.hasAttribute('data-live')) openLive(t.getAttribute('data-live'));
        else openDetail(t.getAttribute('data-slug'));
      }
    });
    wireTable();
  }

  function wireTable() {
    var ths = app.querySelectorAll('table.board thead th[data-sort]');
    Array.prototype.forEach.call(ths, function (th) {
      th.addEventListener('click', function () {
        var s = th.getAttribute('data-sort');
        if (state.sort === s) state.dir = -state.dir;
        else { state.sort = s; state.dir = s === 'name' || s === 'rank' ? 1 : -1; }
        writeHash(); renderBoard();
      });
    });
    Array.prototype.forEach.call(app.querySelectorAll('table.board thead th[data-sort]'), function (th) {
      if (th.getAttribute('data-sort') === state.sort) {
        var arr = document.createElement('span');
        arr.className = 'arr';
        arr.textContent = state.dir === -1 ? '▼' : '▲';
        th.appendChild(arr);
      }
    });
  }

  /* ---------- detail view ---------- */
  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    renderDetail(slug);
    window.scrollTo(0, 0);
  }
  function openLive(slug) {
    var r = DATA.live.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    state.selected = slug;
    writeHash();
    app.innerHTML = '<section class="detail"><button class="back" id="back">← Back to the board</button>' +
      '<div class="dhead"><div><div class="rankline">Live token · priced by the market</div><h1>' + esc(r.name) + '</h1>' +
      '<div class="sub">' + esc(r.category || 'Uncategorised') + '<span class="dot">·</span>' + esc(chainText(r.chains)) + '</div></div>' +
      '<div class="dval"><div class="k">Market cap</div><div class="v" style="color:#a78bfa">' + fmtUsd(r.mcap_usd) + '</div><div class="n">' + fmtFull(r.mcap_usd) + '</div></div></div>' +
      '<div class="panel"><h2>Why it is not on the board</h2><p class="why">This protocol\'s token already trades, so the market prices it. The radar ranks only protocols whose token does not exist yet, which is where a launch can still be found early. Its TVL is <strong>' + fmtFull(r.tvl_usd) + '</strong> and its seven-day TVL change is <strong>' + fmtPct(r.change_7d) + '</strong>.</p></div>' +
      '</section>';
    app.setAttribute('aria-busy', 'false');
    document.getElementById('back').addEventListener('click', function () { state.selected = null; writeHash(); renderBoard(); });
  }

  function renderDetail(slug) {
    var r = DATA.rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) { state.selected = null; writeHash(); renderBoard(); return; }
    var model = DATA.model;
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = r.age_days === null ? model.unknown_age_days : r.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var base = r.tvl_usd * model.base_multiple;
    var implied = impliedOf(r, model);
    var plan = farmPlan(r);
    var max = maxImplied();
    var w = Math.max(3, Math.round((implied / max) * 100));
    var neighbours = DATA.rows.filter(function (x) { return Math.abs(x.rank - r.rank) <= 3 && x.slug !== r.slug; }).slice(0, 4);
    var tvlRank = DATA.rows.filter(function (x) { return x.tvl_usd > r.tvl_usd; }).length + 1;

    app.innerHTML = '<section class="detail">' +
      '<button class="back" id="back">← Back to the board</button>' +
      '<div class="dhead"><div><div class="rankline">Rank ' + r.rank + ' of ' + DATA.board_size + ' · pre-token</div>' +
      '<h1>' + esc(r.name) + '</h1>' +
      '<div class="sub">' + esc(r.category || 'Uncategorised') + '<span class="dot">·</span>' + esc(r.chains && r.chains.length ? r.chains.join(' · ') : 'chain unknown') + '<span class="dot">·</span>tracked since ' + esc(r.listed_at || 'unknown') + '</div></div>' +
      '<div class="dval"><div class="k">Implied value</div><div class="v">' + fmtUsd(implied) + '</div><div class="n">' + fmtFull(implied) + '</div></div></div>' +
      '<div class="stats">' +
      '<div class="stat"><div class="k">TVL</div><div class="v">' + fmtUsd(r.tvl_usd) + '</div></div>' +
      '<div class="stat"><div class="k">7-day change</div><div class="v ' + pctClass(r.change_7d) + '">' + fmtPct(r.change_7d) + '</div></div>' +
      '<div class="stat"><div class="k">Tokenless age</div><div class="v">' + fmtAge(r.age_days) + '</div></div>' +
      '<div class="stat"><div class="k">TVL rank</div><div class="v">#' + tvlRank + '</div></div>' +
      '</div>' +
      '<div class="dgrid"><div class="panel"><h2>Farm plan</h2><ol class="farm">' +
      plan.map(function (s) { return '<li><div class="t">' + esc(s.t) + '</div><div class="meta"><span>Cost: ' + esc(s.c) + '</span><span>Time: ' + esc(s.w) + '</span></div></li>'; }).join('') +
      '</ol></div>' +
      '<aside><div class="panel modelbox"><h2>The model, for this row</h2>' +
      '<div class="mrow"><span class="lbl">TVL × base multiple</span><span class="num">' + fmtUsd(r.tvl_usd) + ' × ' + model.base_multiple + ' = ' + fmtUsd(base) + '</span></div>' +
      '<div class="bar"><i style="width:' + Math.max(2, Math.min(100, Math.round((base / Math.max(implied, 1)) * 100))) + '%"></i></div>' +
      '<div class="mrow"><span class="lbl">Growth multiplier</span><span class="num">' + growthMult.toFixed(3) + '×</span></div>' +
      '<div class="bar m"><i style="width:' + Math.max(2, Math.min(100, Math.round(((growthMult - 0.45) / 1.2) * 100))) + '%"></i></div>' +
      '<div class="mrow"><span class="lbl">Maturity multiplier</span><span class="num">' + maturity.toFixed(3) + '×</span></div>' +
      '<div class="bar"><i style="width:' + Math.max(2, Math.min(100, Math.round(((maturity - model.maturity_floor) / model.maturity_range) * 100))) + '%"></i></div>' +
      '<div class="mrow"><span class="lbl">Implied value</span><span class="num" style="color:#fbbf24">' + fmtFull(implied) + '</span></div>' +
      '<div class="bar"><i style="width:' + w + '%"></i></div>' +
      '<div class="formula">implied = ' + fmtUsd(r.tvl_usd) + ' × <b>' + model.base_multiple + '</b> × <b>' + growthMult.toFixed(3) + '</b> × <b>' + maturity.toFixed(3) + '</b></div>' +
      '<p class="why"><strong>Why it ranks here.</strong> It holds <strong>' + fmtFull(r.tvl_usd) + '</strong> of TVL (rank #' + tvlRank + '), its TVL moved <strong>' + fmtPct(r.change_7d) + '</strong> over seven days, and it has run <strong>' + fmtAge(r.age_days) + '</strong> with no token. The same three figures score every row.</p>' +
      '</div>' +
      '<div class="panel related"><h3>Nearby on the board</h3>' + neighbours.map(function (n) {
        return '<div class="relrow" data-slug="' + esc(n.slug) + '"><span class="n">#' + n.rank + ' ' + esc(n.name) + '</span><span class="v">' + fmtUsd(n.implied_value_usd) + '</span></div>';
      }).join('') + '</div></aside></div></section>';
    app.setAttribute('aria-busy', 'false');
    document.getElementById('back').addEventListener('click', function () { state.selected = null; writeHash(); renderBoard(); });
    Array.prototype.forEach.call(app.querySelectorAll('.relrow'), function (row) {
      row.addEventListener('click', function () { openDetail(row.getAttribute('data-slug')); });
    });
  }

  /* ---------- boot ---------- */
  document.getElementById('ver').textContent = DATA.model_version;
  document.getElementById('asof').textContent = 'snapshot ' + DATA.as_of;
  document.getElementById('floor').textContent = '$' + Math.round(DATA.floor_usd / 1e6) + 'M floor';
  document.getElementById('footsrc').textContent = DATA.source + '. Model ' + DATA.model_version + ' · ' + DATA.board_size + ' rows · snapshot ' + DATA.as_of + '.';

  readHash();
  if (state.selected) {
    var isLive = DATA.live.some(function (x) { return x.slug === state.selected; });
    if (isLive) openLive(state.selected);
    else renderDetail(state.selected);
  } else {
    renderBoard();
  }
})();
