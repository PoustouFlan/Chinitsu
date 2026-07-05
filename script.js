if (!window.VALID_HANDS) {
    alert("Warning: hands_data.js could not be loaded. Please make sure you generated it with the python script first!");
}

const CLUES = [
    {r: 6, c: 6, v: 1}, {r: 4, c: 4, v: 2}, {r: 2, c: 2, v: 3},
    {r: 6, c: 0, v: 4}, {r: 4, c: 1, v: 5}, {r: 8, c: 4, v: 6},
    {r: 2, c: 7, v: 7}, {r: 0, c: 5, v: 8}, {r: 5, c: 8, v: 9}
];

const ZONES = [
    { id: 0, letter: 'A', color: "R", req: ["churen"], cells: [[1,1],[2,1],[3,1],[1,2],[2,2],[3,2],[4,2],[1,3],[2,3],[3,3],[4,3],[2,4],[3,4],[4,4]] },
    { id: 1, letter: 'B', color: "G", req: ["chiitoi"], cells: [[2,1],[3,1],[4,1],[5,1],[6,1],[7,1],[8,1],[3,2],[5,2],[7,2],[4,3],[5,3],[6,3],[5,4]] },
    { id: 2, letter: 'C', color: "R", req: ["pinfu","iitsu","iipeiko"], cells: [[7,1],[8,1],[9,1],[6,2],[7,2],[8,2],[9,2],[6,3],[7,3],[8,3],[9,3],[6,4],[7,4],[8,4]] },
    { id: 3, letter: 'D', color: "B", req: ["ryanpeiko","junchan","pinfu"], cells: [[8,2],[7,3],[8,3],[9,3],[9,4],[6,5],[7,5],[8,5],[9,5],[9,6],[7,7],[8,7],[9,7],[8,8]] },
    { id: 4, letter: 'E', color: "R", req: ["pinfu"], cells: [[6,6],[7,6],[8,6],[6,7],[7,7],[8,7],[9,7],[6,8],[7,8],[8,8],[9,8],[7,9],[8,9],[9,9]] },
    { id: 5, letter: 'F', color: "G", req: ["iipeiko"], cells: [[5,6],[4,7],[5,7],[6,7],[3,8],[5,8],[7,8],[2,9],[3,9],[4,9],[5,9],[6,9],[7,9],[8,9]] },
    { id: 6, letter: 'G', color: "R", req: ["pinfu","iitsu"], cells: [[2,6],[3,6],[4,6],[1,7],[2,7],[3,7],[4,7],[1,8],[2,8],[3,8],[4,8],[1,9],[2,9],[3,9]] },
    { id: 7, letter: 'H', color: "B", req: ["tan'yao","toitoi"], cells: [[2,2],[1,3],[2,3],[3,3],[1,4],[1,5],[2,5],[3,5],[4,5],[1,6],[1,7],[2,7],[3,7],[2,8]] }
];

// --- App State ---
let isGameWon = false;
let isPaused = false; 
let currentLang = 'en';
let inputMode = 'normal';

let selectedCells = []; 
let activeCursor = null; 

let elapsedSeconds = 0;
let gridData = Array(9).fill().map(() => Array(9).fill().map(() => ({
    val: "",
    corners: new Set(),
    centers: new Set(),
    given: false
})));

// --- State Management (Undo / Redo) ---
let undoStack = [];
let redoStack = [];

function cloneGrid(grid) {
    return grid.map(row => row.map(cell => ({
        val: cell.val,
        corners: new Set(cell.corners),
        centers: new Set(cell.centers),
        given: cell.given
    })));
}

function pushState() {
    undoStack.push(cloneGrid(gridData));
    redoStack = []; 
    updateUndoRedoUI();
}

function undo() {
    if (isGameWon || isPaused || undoStack.length === 0) return;
    redoStack.push(cloneGrid(gridData));
    gridData = undoStack.pop();
    refreshGridAfterStateChange();
}

function redo() {
    if (isGameWon || isPaused || redoStack.length === 0) return;
    undoStack.push(cloneGrid(gridData));
    gridData = redoStack.pop();
    refreshGridAfterStateChange();
}

function refreshGridAfterStateChange() {
    for(let r=0; r<9; r++) {
        for(let c=0; c<9; c++) {
            renderCell(r, c);
        }
    }
    validateInteractions();
    saveGameState();
    updateUndoRedoUI();
}

function updateUndoRedoUI() {
    let undoBtn = document.getElementById('undo-btn');
    let redoBtn = document.getElementById('redo-btn');
    if(undoBtn) {
        undoBtn.disabled = undoStack.length === 0;
        undoBtn.classList.toggle('opacity-50', undoStack.length === 0);
        undoBtn.classList.toggle('cursor-not-allowed', undoStack.length === 0);
    }
    if(redoBtn) {
        redoBtn.disabled = redoStack.length === 0;
        redoBtn.classList.toggle('opacity-50', redoStack.length === 0);
        redoBtn.classList.toggle('cursor-not-allowed', redoStack.length === 0);
    }
}

// --- Local Storage ---
function saveGameState() {
    if(isGameWon) return;
    let serializedGrid = gridData.map(row => row.map(cell => ({
        val: cell.val,
        corners: Array.from(cell.corners),
        centers: Array.from(cell.centers),
        given: cell.given
    })));

    let saveData = {
        grid: serializedGrid,
        elapsedSeconds: elapsedSeconds,
        isGameWon: isGameWon
    };
    localStorage.setItem('chinitsu_save', JSON.stringify(saveData));
}

function loadGameState() {
    let saved = localStorage.getItem('chinitsu_save');
    if (saved) {
        try {
            let parsed = JSON.parse(saved);
            elapsedSeconds = parsed.elapsedSeconds || 0;
            isGameWon = parsed.isGameWon || false;

            for(let r=0; r<9; r++) {
                for(let c=0; c<9; c++) {
                    if(parsed.grid[r] && parsed.grid[r][c]) {
                        let sc = parsed.grid[r][c];
                        gridData[r][c].val = sc.val || "";
                        gridData[r][c].corners = new Set(sc.corners || []);
                        gridData[r][c].centers = new Set(sc.centers || []);
                        gridData[r][c].given = sc.given || false;
                    }
                }
            }
            return true;
        } catch(e) {
            console.error("Corrupted save data", e);
            return false;
        }
    }
    return false;
}

function resetGame() {
    if(confirm(i18n[currentLang].ui.resetConfirm)) {
        window.removeEventListener('beforeunload', saveGameState);
        localStorage.removeItem('chinitsu_save');
        elapsedSeconds = 0;
        location.reload();
    }
}

// --- Timer & Pause Logic ---
let timerInterval = setInterval(() => {
    if(isGameWon || isPaused) return;
    elapsedSeconds++;
    updateTimerUI();
}, 1000);

function updateTimerUI() {
    let m = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    let s = String(elapsedSeconds % 60).padStart(2, '0');
    document.getElementById('timer').innerText = `${m}:${s}`;
}

function clearSelection() {
    selectedCells.forEach(({r, c}) => document.getElementById(`cell-${r}-${c}`).classList.remove('selected'));
    selectedCells = [];
    activeCursor = null;
}

function togglePause() {
    if(isGameWon) return;
    isPaused = !isPaused;

    const boardContainer = document.getElementById('board-container');
    const pauseIcon = document.getElementById('pause-icon');

    if(isPaused) {
        boardContainer.classList.add('board-paused');
        clearSelection(); 
        
        pauseIcon.innerHTML = `<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd" />`;
    } else {
        boardContainer.classList.remove('board-paused');
        pauseIcon.innerHTML = `<path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />`;
    }
}

window.addEventListener('beforeunload', saveGameState);

// --- Rules Texts ---
const EN_RULES = `
    <h3 class="text-2xl sm:text-3xl font-bold mb-4 sm:mb-6">Rules</h3>
    <ol class="list-decimal list-outside ml-6 space-y-4 text-sm sm:text-lg">
        <li><strong>Standard Sudoku Rules apply.</strong></li>
        <li><strong>Each of the eight delimited regions contains a valid Riichi Mahjong Chinitsu (Full Flush) hand.</strong> A valid hand is a 14-tile hand that generally consists of four melds and a pair, a meld being either a sequence/Chow (three consecutive digits) or a triplet/Pung (three identical digits). For instance, 11133345567777 is a valid hand (111 + 33 + 345 + 567 + 777). The only exception to this rule is that Seven Pairs is also allowed (11334466778899 is valid!).</li>
        <li><strong>Specific harmonies (Yaku) exist in Mahjong that allow us to classify the hands.</strong> Here are the harmonies we are interested in:
            <ul class="list-disc list-outside ml-6 mt-4 space-y-3">
                <li><strong>断幺九 (All Simples)</strong>: the hand does not contain any 1 nor 9. 22234566777888 is a valid All Simples hand (222 + 345 + 66 + 777 + 888).</li>
                <li><strong>対々 (All Pungs)</strong>: the hand can be considered as specifically four triplets and one pair (no chows). 11144666777888 is a valid All Pungs hand.</li>
                <li><strong>平和 (Pinfu)</strong>: the hand can be considered as specifically four sequences and one pair (no triplets). 12233344555678 is a valid Pinfu hand (123 + 234 + 345 + 55 + 678).</li>
                <li><strong>一通 (Pure Straight)</strong>: the hand contains the sequences 123, 456, and 789. 12233445677789 is a valid Pure Straight hand (123 + 234 + 456 + 77 + 789). Note that even if all digits from 1 to 9 are included and the hand is valid, a hand such as 12233456778999 (123 + 234 + 567 + 789 + 99) is not considered as Pure Straight (no way to make the hand valid when isolating the three sequences 123, 456, and 789).</li>
                <li><strong>一盃口 (Double Chow)</strong>: the hand contains twice the same sequence. 11223334566677 is a valid Double Chow hand (123 + 123 + 345 + 666 + 77). All Pungs always takes precedence over Double Chow, meaning 11144666777888 will be considered as (111 + 44 + 666 + 777 + 888) and not (111 + 44 + 678 + 678 + 678) and therefore will <b>not</b> be considered Double Chow.</li>
                <li><strong>二盃口 (Twice Double Chow)</strong>: the hand contains two pairs of twice the same sequence. 11223355667777 is a valid Twice Double Chow hand (123 + 123 + 567 + 567 + 77). Twice Double Chow is not compatible with Seven Pairs (and Twice Double Chow is always preferred over Seven Pairs when it is ambiguous).</li>
                <li><strong>純全 (Outside Hand)</strong>: the five groups contain at least a 1 or a 9. 11112377889999 is a valid Outside Hand (111 + 123 + 789 + 789 + 99).</li>
                <li><strong>九連宝燈 (Nine Gates)</strong>: the hand follows the form 1112345678999 + one additional digit. You can convince yourself that adding any other numbered tile will make a valid hand. 11122345678999 is an example of valid Nine Gates (111 + 22 + 345 + 678 + 999).</li>
                <li><strong>七対子 (Seven Pairs)</strong>: the hand does not follow the normal Mahjong structure, but instead consists of seven <em>distinct</em> pairs. 11335566778899 is a valid Seven Pairs hand. 11223355667788 is not Seven Pairs but rather Twice Double Chow. 11112233557788 is not a valid hand.</li>
            </ul>
        </li>
    </ol>
    <p class="mt-6 text-sm sm:text-lg">ALL harmonies present in each of the eight regions are listed (meaning, if a harmony is not listed, it is not present!)</p>
`;

const JP_RULES = `
    <h3 class="text-2xl sm:text-3xl font-bold mb-4 sm:mb-6">ルール</h3>
    <ol class="list-decimal list-outside ml-6 space-y-4 text-sm sm:text-lg">
        <li><strong>通常の数独のルールが適用されます。</strong></li>
        <li><strong>区切られた8つの領域はそれぞれ、有効な清一色の形になります。</strong>（4面子1雀頭、または七対子。例: 11133345567777 や 11334466778899 は有効です）</li>
        <li><strong>以下の役を用いて手を分類します：</strong>
            <ul class="list-disc list-outside ml-6 mt-4 space-y-3">
                <li><strong>断幺九 (All Simples)</strong>: 1と9を含まない。22234566777888 は有効な断幺九の手（222 + 345 + 66 + 777 + 888）。</li>
                <li><strong>対々 (All Pungs)</strong>: 4つの刻子と1つの雀頭で構成される（順子なし）。11144666777888 は有効な対々の手。</li>
                <li><strong>平和 (Pinfu)</strong>: 4つの順子と1つの雀頭で構成される（刻子なし）。12233344555678 は有効な平和の手（123 + 234 + 345 + 55 + 678）。</li>
                <li><strong>一通 (Pure Straight)</strong>: 123、456、789の順子を含む。12233445677789 は有効な一通の手（123 + 234 + 456 + 77 + 789）。注意：1から9までのすべての数字が含まれていて手が有効であっても、12233456778999 (123 + 234 + 567 + 789 + 99) のような手は一通とはみなされない（123、456、789の3つの順子を分離して有効な手にすることができないため）。</li>
                <li><strong>一盃口 (Double Chow)</strong>: 全く同じ順子が2つある。11223334566677 は有効な一盃口の手（123 + 123 + 345 + 666 + 77）。</li>
                <li><strong>二盃口 (Twice Double Chow)</strong>: 全く同じ順子が2組ある。11223355667777 は有効な二盃口の手（123 + 123 + 567 + 567 + 77）。七対子とは複合せず、二盃口が優先される。</li>
                <li><strong>純全 (Outside Hand)</strong>: 全ての面子と雀頭に1または9が含まれる。11112377889999 は有効な純全の手（111 + 123 + 789 + 789 + 99）。</li>
                <li><strong>九連宝燈 (Nine Gates)</strong>: 1112345678999の形＋任意の数牌1枚。任意の数牌を加えても有効な手になることを確認できる。11122345678999 は有効な九連宝燈の例（111 + 22 + 345 + 678 + 999）。</li>
                <li><strong>七対子 (Seven Pairs)</strong>: 通常の麻雀の形ではなく、7つの<em>異なる</em>対子で構成される。11335566778899 は有効な七対子の手。11223355667788 は七対子ではなく二盃口。11112233557788 は無効な手。</li>
            </ul>
        </li>
    </ol>
    <p class="mt-6 text-sm sm:text-lg">各領域に存在するすべての役がリストされています（記載されていない役は含まれません！）</p>
`;

const i18n = {
    en: {
        yakus: {
            "churen": "Nine Gates", "chiitoi": "Seven Pairs", "pinfu": "Pinfu", "iitsu": "Pure Straight",
            "iipeiko": "Double Chow", "ryanpeiko": "Twice Double Chow", "junchan": "Outside Hand",
            "tan'yao": "All Simples", "toitoi": "All Pungs"
        },
        ui: { 
            title: "Chinitsu", checkerTitle: "Yaku Checker", checkerDesc: "Enter 14 digits (1-9) to check their valid Yakus.", 
            submit: "Submit Answer", kbdTitle: "Keyboard Shortcuts", reset: "Reset Puzzle", resetConfirm: "Are you sure you want to completely reset the puzzle?", 
            legendTitle: "Legend", autoFill: "Auto-Fill Corners (✎)", 
            pdf: "Download PDF", modeNormal: "Normal", modeCorner: "Corner", modeCenter: "Center", del: "Delete (⌫)",
            undo: "↩ Undo", redo: "Redo ↪", 
            hofTitle: "Hall of Fame - Official Solvers", hofDesc: "A huge congratulations to the 16 players who successfully solved this puzzle entirely by hand! Please send a screenshot of the completed grid together with a write-up explaining how you solved it to be added to the table. Contact me either at @PoustouFlan on Discord or by e-mail at quentin.rataud@gmail.com.",
            hofPlayer: "Player", hofDate: "Date",
            kbd1: "• <span class=\"font-bold\">Ctrl+Click:</span> Multi-select",
            kbd2: "• <span class=\"font-bold\">Digit:</span> Follows selected menu",
            kbd3: "• <span class=\"font-bold\">Shift+Digit:</span> Force Corner Mark",
            kbd4: "• <span class=\"font-bold\">Ctrl+Digit:</span> Force Center Mark",
            kbd5: "• <span class=\"font-bold\">Del/Bksp:</span> Clear all cell marks",
            kbd6: "• <span class=\"font-bold\">Ctrl+Z/Y:</span> Undo / Redo",
            kbd7: "• <span class=\"font-bold\">Arrows/WASD:</span> Move Selection",
            msgIncomplete: "The grid is incomplete!",
            msgErrors: "There are still some errors!",
            msgSuccess: "Congratulations. Perfect Solution. Please send your detailed write-up to @PoustouFlan on Discord to be included in the Hall of Fame.",
            checkerValid: "✔ Valid", checkerInvalid: "✘ Invalid Chinitsu Hand"
        },
        rulesHTML: EN_RULES
    },
    jp: {
        yakus: {
            "churen": "九連宝燈", "chiitoi": "七対子", "pinfu": "平和", "iitsu": "一通",
            "iipeiko": "一盃口", "ryanpeiko": "二盃口", "junchan": "純全",
            "tan'yao": "断幺九", "toitoi": "対々"
        },
        ui: { 
            title: "Chinitsu", checkerTitle: "役チェッカー", checkerDesc: "14桁を入力して役を確認します。", 
            submit: "回答を送信", kbdTitle: "キーボードショートカット", reset: "リセット", resetConfirm: "パズルを完全にリセットしてもよろしいですか？", 
            legendTitle: "凡例", autoFill: "候補を自動入力 (✎)",
            pdf: "PDFをダウンロード", modeNormal: "通常", modeCorner: "コーナー", modeCenter: "センター", del: "削除 (⌫)",
            undo: "↩ 元に戻す", redo: "やり直す ↪",
            hofTitle: "殿堂入り - 公式の正解者", hofDesc: "このパズルを完全に手作業で解いたプレイヤーに盛大な拍手を！",
            hofPlayer: "プレイヤー", hofDate: "日付",
            kbd1: "• <span class=\"font-bold\">Ctrl+クリック:</span> 複数選択",
            kbd2: "• <span class=\"font-bold\">数字:</span> 選択中のモード",
            kbd3: "• <span class=\"font-bold\">Shift+数字:</span> コーナーに入力",
            kbd4: "• <span class=\"font-bold\">Ctrl+数字:</span> センターに入力",
            kbd5: "• <span class=\"font-bold\">Del/Backspace:</span> メモを消去",
            kbd6: "• <span class=\"font-bold\">Ctrl+Z/Y:</span> 元に戻す / やり直す",
            kbd7: "• <span class=\"font-bold\">矢印キー/WASD:</span> 選択を移動",
            msgIncomplete: "グリッドが未完成です！",
            msgErrors: "まだエラーがあります！",
            msgSuccess: "おめでとうございます。正解です。殿堂入りをご希望の場合は、Discordの @PoustouFlan に詳細な解説をお送りください。",
            checkerValid: "✔ 有効", checkerInvalid: "✘ 無効な清一色の形"
        },
        rulesHTML: JP_RULES
    }
};

// --- Core Engine ---
function renderLabelHTML(z, gotYakus = null) {
    let reqText = z.req.map(y => i18n[currentLang].yakus[y]).join('<br>');
    let gotText = gotYakus ? `<div class='text-xs mt-1 text-gray-500 font-normal leading-tight'>(Got:<br>${gotYakus.map(y => i18n[currentLang].yakus[y]).join('<br>')})</div>` : "";

    return `
        <div class="hidden lg:block font-bold text-base lg:text-xl leading-tight">${reqText}${gotText}</div>
        <div class="block lg:hidden font-black text-2xl sm:text-3xl">${z.letter}</div>
    `;
}

function buildLegendItem(z, status, gotYakus = null) {
    let reqText = z.req.map(y => i18n[currentLang].yakus[y]).join(', ');
    let colorClass = `label-${z.color}`;

    let statusClass = "text-gray-700";
    if (status === 'valid') statusClass = "text-green-600 line-through";
    if (status === 'invalid') statusClass = "text-red-600";

    let gotText = gotYakus ? `<span class="text-xs text-red-500 ml-1">(Got: ${gotYakus.map(y => i18n[currentLang].yakus[y]).join(', ')})</span>` : "";

    return `<div class="mb-1.5 leading-snug"><span class="font-bold ${colorClass} text-lg mr-1">${z.letter}:</span> <span class="${statusClass} font-semibold">${reqText}</span>${gotText}</div>`;
}

function initGrid() {
    let stateLoaded = loadGameState();

    if (!stateLoaded) {
        CLUES.forEach(c => {
            gridData[c.r][c.c].val = String(c.v);
            gridData[c.r][c.c].given = true;
        });
    }

    const gridEl = document.getElementById('sudoku-grid');
    gridEl.innerHTML = '';

    for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
            let cellZones = ZONES.filter(z => z.cells.some(pos => pos[0]-1 === c && pos[1]-1 === r));
            let bgClass = "bg-white";
            if (cellZones.length === 1) bgClass = `bg-color-${cellZones[0].color}`;
            else if (cellZones.length === 2) {
                let colors = cellZones.map(z => z.color).sort().join('');
                if (colors === "GR") colors = "RG";
                if (colors === "BR") colors = "RB";
                bgClass = `bg-color-${colors}`;
            }

            let borderClasses = "";
            if (r === 0) borderClasses += " box-top";
            if (c === 0) borderClasses += " box-left";
            if (r % 3 === 2) borderClasses += " box-bottom";
            if (c % 3 === 2) borderClasses += " box-right";

            let givenClass = gridData[r][c].given ? "given" : "";

            let cellHTML = `
                <div id="cell-${r}-${c}" class="cell ${bgClass} ${borderClasses} ${givenClass}" onclick="selectCell(${r}, ${c}, event)">
                    <div class="center-marks" id="center-${r}-${c}"></div>
                    <div class="corner-marks" id="corner-${r}-${c}"></div>
                    <div class="digit" id="digit-${r}-${c}"></div>
                </div>
            `;
            gridEl.insertAdjacentHTML('beforeend', cellHTML);
            renderCell(r, c);
        }
    }

    updateTimerUI();
    validateInteractions();
    updateUndoRedoUI();

    if (isGameWon) {
        let msgEl = document.getElementById('submit-msg');
        msgEl.innerText = i18n[currentLang].ui.msgSuccess;
        msgEl.className = "text-xl font-bold text-green-700 transition-opacity duration-300 text-center opacity-100 mt-4 max-w-2xl bg-green-100 p-4 border border-green-300 rounded";
    }
}

function selectCell(r, c, e) {
    if(isGameWon || isPaused) return; 

    let isMulti = e && (e.ctrlKey || e.metaKey);

    if (isMulti) {
        let index = selectedCells.findIndex(cell => cell.r === r && cell.c === c);
        if (index > -1) {
            selectedCells.splice(index, 1);
            document.getElementById(`cell-${r}-${c}`).classList.remove('selected');
            if (activeCursor && activeCursor.r === r && activeCursor.c === c) {
                activeCursor = selectedCells.length > 0 ? selectedCells[selectedCells.length - 1] : null;
            }
        } else {
            selectedCells.push({r, c});
            document.getElementById(`cell-${r}-${c}`).classList.add('selected');
            activeCursor = {r, c};
        }
    } else {
        clearSelection();
        selectedCells = [{r, c}];
        document.getElementById(`cell-${r}-${c}`).classList.add('selected');
        activeCursor = {r, c};
    }
}

function updateMenuUI(mode) {
    ['normal', 'corner', 'center'].forEach(m => {
        let btn = document.getElementById(`mode-${m}`);
        if(m === mode) {
            btn.className = "flex-1 py-1 rounded bg-white shadow text-sm font-bold text-gray-800 transition";
        } else {
            btn.className = "flex-1 py-1 rounded text-sm text-gray-500 hover:text-gray-800 transition";
        }
    });
}

function setMode(mode) {
    if(isGameWon || isPaused) return; 
    inputMode = mode;
    updateMenuUI(mode);
}

function getActiveMode(e) {
    if (e.shiftKey) return 'corner';
    if (e.ctrlKey || e.metaKey) return 'center';
    return inputMode;
}

function autoFillCorners() {
    if(isGameWon || isPaused) return; 
    pushState();

    for(let r=0; r<9; r++) {
        for(let c=0; c<9; c++) {
            if(gridData[r][c].val !== "") continue; 

            let possible = new Set(['1','2','3','4','5','6','7','8','9']);

            for(let i=0; i<9; i++) {
                if(gridData[r][i].val) possible.delete(gridData[r][i].val);
                if(gridData[i][c].val) possible.delete(gridData[i][c].val);
            }

            let br = Math.floor(r/3)*3, bc = Math.floor(c/3)*3;
            for(let ir=0; ir<3; ir++) {
                for(let ic=0; ic<3; ic++) {
                    if(gridData[br+ir][bc+ic].val) {
                        possible.delete(gridData[br+ir][bc+ic].val);
                    }
                }
            }

            gridData[r][c].corners = possible;
            renderCell(r, c);
        }
    }
    saveGameState();
}

function inputDigit(num, forceMode = null) {
    if (selectedCells.length === 0 || isGameWon || isPaused) return; 
    
    // Clear error states on input if puzzle isn't won yet
    let msgEl = document.getElementById('submit-msg');
    if (!isGameWon) {
        msgEl.className = "text-xl font-bold mt-4 opacity-0 transition-opacity duration-300 text-center max-w-2xl";
    }

    let effectiveMode = forceMode || inputMode;
    let s = String(num);

    let willChange = false;
    for (let {r, c} of selectedCells) {
        let cell = gridData[r][c];
        if(cell.given) continue;

        if (num === 0) {
            let modeToClear = forceMode || 'all';
            if (modeToClear === 'corner' && cell.corners.size > 0) willChange = true;
            else if (modeToClear === 'center' && cell.centers.size > 0) willChange = true;
            else if (modeToClear === 'all' && (cell.val !== "" || cell.corners.size > 0 || cell.centers.size > 0)) willChange = true;
        } else {
            if (effectiveMode === 'normal') willChange = true;
            else if (effectiveMode === 'center' && cell.val === "") willChange = true;
            else if (effectiveMode === 'corner' && cell.val === "") willChange = true;
        }
        if (willChange) break;
    }

    if (!willChange) return;

    pushState();

    for (let {r, c} of selectedCells) {
        let cell = gridData[r][c];
        if(cell.given) continue;

        if (num === 0) {
            let modeToClear = forceMode || 'all';
            if (modeToClear === 'corner') cell.corners.clear();
            else if (modeToClear === 'center') cell.centers.clear();
            else {
                cell.val = "";
                cell.corners.clear();
                cell.centers.clear();
            }
        } else {
            if (effectiveMode === 'normal') {
                if (cell.val === s) {
                    cell.val = "";
                } else {
                    cell.val = s;
                    cell.corners.clear();
                    cell.centers.clear();
                }
            } else if (effectiveMode === 'center') {
                if (cell.val !== "") continue;
                cell.centers.has(s) ? cell.centers.delete(s) : cell.centers.add(s);
            } else if (effectiveMode === 'corner') {
                if (cell.val !== "") continue;
                cell.corners.has(s) ? cell.corners.delete(s) : cell.corners.add(s);
            }
        }
        renderCell(r, c);
    }
    
    validateInteractions();
    saveGameState();
}

function renderCell(r, c) {
    let cell = gridData[r][c];
    let digitEl = document.getElementById(`digit-${r}-${c}`);
    let centerEl = document.getElementById(`center-${r}-${c}`);
    let cornerEl = document.getElementById(`corner-${r}-${c}`);

    if(cell.val !== "") {
        digitEl.innerText = cell.val;
        centerEl.innerHTML = "";
        cornerEl.innerHTML = "";
    } else {
        digitEl.innerText = "";
        centerEl.innerText = Array.from(cell.centers).sort().join('');

        let cornerHtml = "";
        for(let i=1; i<=9; i++) {
            cornerHtml += `<div>${cell.corners.has(String(i)) ? i : ""}</div>`;
        }
        cornerEl.innerHTML = cornerHtml;
    }
}

// --- Key Bindings ---
document.addEventListener('keydown', (e) => {
    if(isGameWon || isPaused || e.target.tagName.toLowerCase() === 'input') return; 

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
    }

    updateMenuUI(getActiveMode(e));

    let num = null;
    if (e.code.startsWith('Digit') && e.code.length === 6) num = parseInt(e.code.slice(5));
    if (e.code.startsWith('Numpad') && e.code.length === 7) num = parseInt(e.code.slice(6));

    if (num !== null && num >= 1 && num <= 9) {
        e.preventDefault();
        inputDigit(num, getActiveMode(e));
    }

    if (e.code === 'Backspace' || e.code === 'Delete') {
        e.preventDefault();
        let mode = 'all';
        if (e.shiftKey) mode = 'corner';
        else if (e.ctrlKey || e.metaKey) mode = 'center';
        inputDigit(0, mode);
    }

    if (e.key.startsWith('Arrow') || ['w','a','s','d'].includes(e.key.toLowerCase())) {
        if(!activeCursor) { selectCell(4,4, e); return; }
        e.preventDefault();
        let {r, c} = activeCursor;
        if(e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') r = Math.max(0, r-1);
        if(e.key === 'ArrowDown' || e.key.toLowerCase() === 's') r = Math.min(8, r+1);
        if(e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') c = Math.max(0, c-1);
        if(e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') c = Math.min(8, c+1);
        
        selectCell(r, c);
    }
});

document.addEventListener('keyup', (e) => {
    if(isGameWon || isPaused || e.target.tagName.toLowerCase() === 'input') return; 
    updateMenuUI(getActiveMode(e));
});

// --- Global Click to Deselect ---
document.addEventListener('click', (e) => {
    if (isGameWon || isPaused) return;
    if (!e.target.closest('.cell') && !e.target.closest('button') && !e.target.closest('a')) {
        clearSelection();
    }
});

// --- Logic Validation ---
function validateInteractions() {
    let allValidSudoku = true;

    for(let r=0; r<9; r++) {
        for(let c=0; c<9; c++) document.getElementById(`cell-${r}-${c}`).classList.remove('conflict');
    }

    for(let r=0; r<9; r++){
        for(let c=0; c<9; c++){
            let val = gridData[r][c].val;
            if(!val) continue;
            let conflict = false;
            for(let i=0; i<9; i++){
                if(i !== c && gridData[r][i].val === val) conflict = true;
                if(i !== r && gridData[i][c].val === val) conflict = true;
            }
            let br = Math.floor(r/3)*3, bc = Math.floor(c/3)*3;
            for(let ir=0; ir<3; ir++){
                for(let ic=0; ic<3; ic++){
                    if((br+ir !== r || bc+ic !== c) && gridData[br+ir][bc+ic].val === val) conflict = true;
                }
            }
            if(conflict) {
                allValidSudoku = false;
                if(!gridData[r][c].given) document.getElementById(`cell-${r}-${c}`).classList.add('conflict');
            }
        }
    }

    let legendHTML = `<h4 class="font-bold mb-3 text-center text-gray-700 uppercase border-b pb-1">${i18n[currentLang].ui.legendTitle}</h4><div class="grid grid-cols-1 sm:grid-cols-2 gap-x-2">`;

    for(let z of ZONES) {
        let lblEl = document.getElementById(`lbl-${z.id}`);
        let digits = [];
        let full = true;

        for(let pos of z.cells) {
            let v = gridData[pos[1]-1][pos[0]-1].val;
            if(!v) { full = false; break; }
            digits.push(v);
        }

        if(!full) {
            lblEl.classList.remove('label-valid', 'label-invalid');
            lblEl.innerHTML = renderLabelHTML(z);
            legendHTML += buildLegendItem(z, 'pending');
            continue;
        }

        digits.sort();
        let handStr = digits.join("");
        let validYakus = window.VALID_HANDS ? window.VALID_HANDS[handStr] : null;

        if (!validYakus) {
            lblEl.classList.add('label-invalid');
            lblEl.classList.remove('label-valid');
            lblEl.innerHTML = renderLabelHTML(z);
            legendHTML += buildLegendItem(z, 'invalid');
        } else {
            let reqSet = new Set(z.req);
            let handSet = new Set(validYakus);
            let isExact = reqSet.size === handSet.size && [...reqSet].every(x => handSet.has(x));

            if(isExact) {
                lblEl.classList.remove('label-invalid');
                lblEl.classList.add('label-valid');
                lblEl.innerHTML = renderLabelHTML(z);
                legendHTML += buildLegendItem(z, 'valid');
            } else {
                lblEl.classList.add('label-invalid');
                lblEl.classList.remove('label-valid');
                lblEl.innerHTML = renderLabelHTML(z, validYakus);
                legendHTML += buildLegendItem(z, 'invalid', validYakus);
            }
        }
    }

    legendHTML += `</div>`;
    document.getElementById('mobile-legend').innerHTML = legendHTML;

    return allValidSudoku;
}

// --- Actions ---
document.getElementById('yaku-checker-input').addEventListener('input', (e) => {
    let val = e.target.value.replace(/[^1-9]/g, '');
    e.target.value = val;
    let res = document.getElementById('yaku-checker-result');

    if(val.length < 14) {
        res.innerHTML = "";
        return;
    }

    let sorted = val.split('').sort().join('');
    let yakus = window.VALID_HANDS ? window.VALID_HANDS[sorted] : null;

    if(!yakus) {
        res.innerHTML = `<span class="text-red-600">${i18n[currentLang].ui.checkerInvalid}</span>`;
    } else {
        res.innerHTML = `<span class="text-green-600">${i18n[currentLang].ui.checkerValid}</span><br>` + yakus.map(y => i18n[currentLang].yakus[y]).join('<br>');
    }
});

function submitGrid() {
    if(isGameWon || isPaused) return; 

    let msgEl = document.getElementById('submit-msg');
    let isSudokuValid = validateInteractions();
    let complete = true;
    for(let r=0; r<9; r++) for(let c=0; c<9; c++) {
        if(gridData[r][c].val === "") complete = false;
    }

    if(!complete) {
        msgEl.innerText = i18n[currentLang].ui.msgIncomplete;
        msgEl.className = "text-xl font-bold text-red-600 transition-opacity duration-300 text-center opacity-100 mt-4 max-w-2xl";
        return;
    }

    let allZonesValid = ZONES.every(z => document.getElementById(`lbl-${z.id}`).classList.contains('label-valid'));

    if(!isSudokuValid || !allZonesValid) {
        msgEl.innerText = i18n[currentLang].ui.msgErrors;
        msgEl.className = "text-xl font-bold text-red-600 transition-opacity duration-300 text-center opacity-100 mt-4 max-w-2xl";
    } else {
        msgEl.innerText = i18n[currentLang].ui.msgSuccess;
        msgEl.className = "text-xl font-bold text-green-700 transition-opacity duration-300 text-center opacity-100 mt-4 max-w-2xl bg-green-100 p-4 border border-green-300 rounded";
        isGameWon = true;

        clearSelection();
        saveGameState();
    }
}

// --- I18n ---
function toggleLang() {
    currentLang = currentLang === 'en' ? 'jp' : 'en';
    applyLocalization();
}

function applyLocalization() {
    let t = i18n[currentLang];
    
    // Main UI
    document.getElementById('title').innerText = t.ui.title;
    document.getElementById('checker-title').innerText = t.ui.checkerTitle;
    document.getElementById('checker-desc').innerText = t.ui.checkerDesc;
    document.getElementById('submit-btn').innerText = t.ui.submit;
    document.getElementById('kbd-title').innerText = t.ui.kbdTitle;
    document.getElementById('reset-btn').title = t.ui.reset;
    document.getElementById('rules-container').innerHTML = t.rulesHTML;
    
    // Keypad & Controls
    document.getElementById('autofill-btn').innerText = t.ui.autoFill;
    document.getElementById('undo-btn').innerText = t.ui.undo;
    document.getElementById('redo-btn').innerText = t.ui.redo;
    document.getElementById('pdf-btn').innerText = t.ui.pdf;
    document.getElementById('mode-normal').innerText = t.ui.modeNormal;
    document.getElementById('mode-corner').innerText = t.ui.modeCorner;
    document.getElementById('mode-center').innerText = t.ui.modeCenter;
    document.getElementById('del-btn').innerText = t.ui.del;

    // Shortcuts
    document.getElementById('kbd-1').innerHTML = t.ui.kbd1;
    document.getElementById('kbd-2').innerHTML = t.ui.kbd2;
    document.getElementById('kbd-3').innerHTML = t.ui.kbd3;
    document.getElementById('kbd-4').innerHTML = t.ui.kbd4;
    document.getElementById('kbd-5').innerHTML = t.ui.kbd5;
    document.getElementById('kbd-6').innerHTML = t.ui.kbd6;
    document.getElementById('kbd-7').innerHTML = t.ui.kbd7;

    // Hall of Fame
    document.getElementById('solvers-title').innerText = t.ui.hofTitle;
    document.getElementById('solvers-desc').innerText = t.ui.hofDesc;
    document.getElementById('hof-col-player').innerText = t.ui.hofPlayer;
    document.getElementById('hof-col-date').innerText = t.ui.hofDate;

    // Update validation messages if already won
    if (isGameWon) {
        document.getElementById('submit-msg').innerText = t.ui.msgSuccess;
    } else if (document.getElementById('submit-msg').innerText !== "") {
        document.getElementById('submit-msg').innerText = ""; 
    }

    // Refresh Yaku Checker Output
    document.getElementById('yaku-checker-input').dispatchEvent(new Event('input'));
    
    validateInteractions();
}

initGrid();
applyLocalization();
