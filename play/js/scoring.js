// Official tennis scoring: points, deuce/advantage, games, sets, tie-breaks, serve rotation, change of ends.
export const PT = ['0', '15', '30', '40'];
export class Match {
  constructor(opts = {}) {
    this.bestOf = opts.bestOf || 3;           // 3 or 5 sets
    this.setsToWin = Math.ceil(this.bestOf / 2);
    this.G = opts.setGames || 6;                 // games needed to win a set (6 normally; short sets for quick play)
    this.names = opts.names || ['Player', 'Opponent'];
    this.firstServer = opts.firstServer ?? 0;
    this.reset();
  }
  reset() {
    this.sets = [];                  // completed sets [[g0,g1],...]
    this.games = [0, 0];             // games in the current set
    this.points = [0, 0];            // raw points in current game / tie-break
    this.setsWon = [0, 0];
    this.tiebreak = false;
    this.server = this.firstServer;  // player serving the current game
    this.tbFirstServer = this.server;
    this.winner = null;
    this.gamesPlayedInSet = 0;
    this.pointLog = [];
    this.stats = [0, 1].map(() => ({ points: 0, aces: 0, doubleFaults: 0, winners: 0, errors: 0, firstIn: 0, firstTot: 0, breakPts: 0, breaks: 0, maxServe: 0, net: 0 }));
    this.longestRally = 0;
    this.events = [];                // last events for UI (game/set/changeEnds)
  }
  // who serves the current point (tie-break rotates every 2 points)
  currentServer() {
    if (!this.tiebreak) return this.server;
    const n = this.points[0] + this.points[1];
    const blocks = Math.floor((n + 1) / 2);
    return blocks % 2 === 0 ? this.tbFirstServer : 1 - this.tbFirstServer;
  }
  // true => deuce court (right), false => ad court (left)
  serveFromDeuce() { return ((this.points[0] + this.points[1]) % 2) === 0; }
  isBreakPoint(receiver) {
    if (this.tiebreak || this.winner !== null) return false;
    const s = this.currentServer(), r = 1 - s;
    if (receiver !== r) return false;
    const [ps, pr] = [this.points[s], this.points[r]];
    return pr >= 3 && pr > ps;
  }
  pointText() {
    const [a, b] = this.points;
    if (this.tiebreak) return [String(a), String(b)];
    if (a >= 3 && b >= 3) { if (a === b) return ['40', '40']; return a > b ? ['AD', '40'] : ['40', 'AD']; }
    return [PT[Math.min(a, 3)], PT[Math.min(b, 3)]];
  }
  callout() { // umpire style
    const [a, b] = this.points, s = this.currentServer();
    if (this.tiebreak) return a === b ? `${a} all` : (s === 0 ? `${a} ${b}` : `${b} ${a}`);
    if (a >= 3 && b >= 3) { if (a === b) return 'Deuce'; return (a > b ? 'Advantage ' + this.names[0] : 'Advantage ' + this.names[1]); }
    const t = this.pointText(); const w = n => n === '0' ? 'love' : n;
    if (a === b) return `${w(t[0])} all`;
    return s === 0 ? `${w(t[0])} ${w(t[1])}` : `${w(t[1])} ${w(t[0])}`;
  }
  // record a point. info: {ace, df, winner, error, rally}
  pointWon(p, info = {}) {
    if (this.winner !== null) return;
    this.events = [];
    const q = 1 - p, s = this.currentServer();
    this.stats[p].points++;
    if (info.ace) this.stats[s].aces++;
    if (info.df) this.stats[s].doubleFaults++;
    if (info.winner) this.stats[p].winners++;
    if (info.error) this.stats[q].errors++;
    if (info.rally > this.longestRally) this.longestRally = info.rally;
    const bp = this.isBreakPoint(p);
    this.points[p]++;
    this.pointLog.push({ p, s });
    const [a, b] = this.points;
    if (this.tiebreak) {
      const n = a + b;
      if ((a >= 7 || b >= 7) && Math.abs(a - b) >= 2) return this._gameWon(p, bp);
      if (n % 6 === 0) this.events.push('changeEnds'); // every six points in a tie-break
      return;
    }
    if (a >= 4 && a - b >= 2) return this._gameWon(0, bp && p === 0 && s !== 0);
    if (b >= 4 && b - a >= 2) return this._gameWon(1, bp && p === 1 && s !== 1);
  }
  _gameWon(p, wasBreak) {
    const s = this.currentServer();
    if (!this.tiebreak && p !== s) this.stats[p].breaks++;
    this.games[p]++; this.gamesPlayedInSet++;
    this.events.push('game');
    this.points = [0, 0];
    const [g0, g1] = this.games;
    let setOver = false;
    if (this.tiebreak) setOver = true;
    else if ((g0 >= this.G || g1 >= this.G) && Math.abs(g0 - g1) >= 2) setOver = true;
    else if (g0 === this.G && g1 === this.G) { this.tiebreak = true; this.tbFirstServer = 1 - this.server; this.events.push('tiebreak'); }
    if (setOver) {
      const setWinner = g0 > g1 ? 0 : 1;
      this.sets.push([g0, g1]); this.setsWon[setWinner]++;
      this.events.push('set');
      this.games = [0, 0]; this.gamesPlayedInSet = 0;
      const wasTB = this.tiebreak; this.tiebreak = false;
      if (this.setsWon[setWinner] >= this.setsToWin) { this.winner = setWinner; this.events.push('match'); return; }
      // after a tie-break the player who received first serves next set
      this.server = wasTB ? 1 - this.tbFirstServer : 1 - this.server;
      if ((g0 + g1) % 2 === 1) this.events.push('changeEnds');
      return;
    }
    if (!this.tiebreak) this.server = 1 - this.server;
    // change of ends after the 1st game and then every two games
    if (this.gamesPlayedInSet % 2 === 1) this.events.push('changeEnds');
  }
  summary() { return { sets: this.sets, games: this.games, points: this.pointText(), server: this.currentServer(), setsWon: this.setsWon, tiebreak: this.tiebreak, winner: this.winner }; }
}
