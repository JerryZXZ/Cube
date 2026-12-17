// 對 cubejs@1.3.2 lib/solve.js 的修正（vendor-cubejs.mjs 產生 vendor 檔時套用）
// 每個修正都要求原文恰好出現指定次數，cubejs 版本不同時會直接報錯，不會默默套用失敗
//
// 問題：cubejs 的兩階段搜尋，兩個階段的深度都從 1 開始，而且只回傳第一個找到的解
//   (a) 第一階段剛好轉回復原時，第二階段仍被迫補一段「繞一圈回原處」的多餘轉動
//       例：打亂 R' B L2 U' B R B → 解法 15 步，第 7 步就已復原，後 8 步 U2 R2 L2 U2 D2 R2 L2 D2 是多餘的
//   (b) 輕度打亂也繞遠路，例：打亂 R → 解法 R U2 D2 R2 L2 U2 D2 L2（8 步）
// 修正：
//   1. 兩階段深度都從 0 開始（並補上初始狀態直接進入第二階段時所需的座標合併）
//      → 搭配以更小的 maxDepth 反覆求解，即可找到更短（時間足夠時為最短）的解
//   2. 可中斷的時限：設定 Cube.searchDeadline（Date.now() 毫秒）後，超時丟出 Error('SearchTimeout')
//   3. 在 maxDepth 內找不到解時回傳 null（原本會因 null.length 當掉）

const PATCHES = [
  {
    name: '第一、二階段搜尋深度從 0 開始',
    count: 2,
    from: 'for (depth = m = 1, ref = maxDepth',
    to: 'for (depth = m = 0, ref = maxDepth',
  },
  {
    name: '初始狀態直接進入第二階段時合併 URtoDF 座標',
    from: `        if (this.parent === null) {
          return;
        }
        // For other states, the phase 2 state is computed based on`,
    to: `        if (this.parent === null) {
          // [本專案修正] 搜尋深度從 0 開始後，初始狀態也可能直接進入第二階段，需在此合併 URtoDF
          if (top) {
            this.URtoDF = this.move('mergeURtoDF', this.URtoUL, this.UBtoDF);
          }
          return;
        }
        // For other states, the phase 2 state is computed based on`,
  },
  {
    name: '時限檢查函式',
    from: `    var State, freeStates, moveNames, phase1, phase1search, phase2, phase2search, solution, state, x;
`,
    to: `    var State, freeStates, moveNames, phase1, phase1search, phase2, phase2search, solution, state, x;
    // [本專案修正] 可中斷的時限：每 1024 個節點檢查一次 Cube.searchDeadline
    var searchNodes = 0;
    var checkDeadline = function() {
      if (Cube.searchDeadline && (++searchNodes & 1023) === 0 && Date.now() > Cube.searchDeadline) {
        throw new Error('SearchTimeout');
      }
    };
`,
  },
  {
    name: '第一階段檢查時限',
    from: `    phase1 = function(state, depth) {
      var len, m, move, next, ref, ref1, results;
`,
    to: `    phase1 = function(state, depth) {
      var len, m, move, next, ref, ref1, results;
      checkDeadline();
`,
  },
  {
    name: '第二階段檢查時限',
    from: `    phase2 = function(state, depth) {
      var len, m, move, next, ref, results;
`,
    to: `    phase2 = function(state, depth) {
      var len, m, move, next, ref, results;
      checkDeadline();
`,
  },
  {
    name: 'solveUpright 找不到解回傳 null',
    from: `    // Trim the trailing space
    if (solution.length > 0) {`,
    to: `    // [本專案修正] maxDepth 內找不到解
    if (solution === null) {
      return null;
    }
    // Trim the trailing space
    if (solution.length > 0) {`,
  },
  {
    name: 'solve 找不到解回傳 null',
    from: `    uprightSolution = clone.solveUpright(maxDepth);
`,
    to: `    uprightSolution = clone.solveUpright(maxDepth);
    // [本專案修正] maxDepth 內找不到解
    if (uprightSolution === null) {
      return null;
    }
`,
  },
];

export function applyCubejsPatches(code) {
  for (const p of PATCHES) {
    const n = code.split(p.from).length - 1;
    const want = p.count ?? 1;
    if (n !== want) throw new Error(`cubejs 修正「${p.name}」：預期原文出現 ${want} 次，實際 ${n} 次（cubejs 版本可能不同）`);
    code = code.replaceAll(p.from, p.to);
  }
  return code;
}

/** 還原修正（僅供從已修正的 vendor 檔重建原文、重新套用時使用） */
export function revertCubejsPatches(code) {
  for (const p of [...PATCHES].reverse()) {
    if (code.includes(p.to)) code = code.replaceAll(p.to, p.from);
  }
  return code;
}
