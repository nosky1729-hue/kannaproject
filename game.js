const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const leftBtn = document.getElementById('leftBtn');
const rightBtn = document.getElementById('rightBtn');
const jumpBtn = document.getElementById('jumpBtn');

// --- ゲーム設定 ---
const GRAVITY = 0.6;
const GROUND_HEIGHT = 50;
const INVINCIBLE_TIME = 60; // 1秒 (60フレーム)
const ANIMATION_TIME = 60; // 各演出の長さ (1秒)
const BASE_CANVAS_WIDTH = 800; // 元のCanvasの幅
const BASE_CANVAS_HEIGHT = 400; // 元のCanvasの高さ

// --- ゴール位置 ---
const GOAL_X_STAGE1 = 6800;
const GOAL_X_STAGE2 = 5000;
const GOAL_X_STAGE3 = 6500;

// --- ゲーム状態 ---
let currentStage = 1;
let gameStatus = 'stageStart'; // playing, stageClear, gameOver, finalClear, stageStart
let cameraX = 0;
let stageMessage = ''; // ステージ開始・クリアメッセージ用
let bloodEffects = []; // 血しぶきエフェクト用
let burstEffects = []; // 弾けるエフェクト用
let currentFallingMeteors = 0; // ステージ1で同時に落ちている隕石の数

// --- プレイヤー ---
const player = {
    x: BASE_CANVAS_WIDTH / 2, // BASE_CANVAS_WIDTHを使用
    y: BASE_CANVAS_HEIGHT - GROUND_HEIGHT, // BASE_CANVAS_HEIGHTを使用
    width: 20,
    height: 40,
    dx: 5,
    dy: 0,
    jumpPower: 15,
    isJumping: false,
    onGround: true,
    walkFrame: 0, // 歩行アニメーション用
    health: 3,
    maxHealth: 3,
    isInvincible: false,
    invincibleTimer: 0,
    isCrushed: false, // 隕石に潰された演出用
    crushedTimer: 0,
    isFallingInHole: false, // 穴に落ちる演出用
    fallingInHoleTimer: 0,
};

// --- オブジェクト ---
let obstacles = [];
let scenery = []; // 木や雲など

// --- 画面リサイズ処理 ---
function resizeGame() {
    const gameArea = document.getElementById('gameCanvas');
    const controlsArea = document.querySelector('.controls');
    const titleArea = document.querySelector('h1');

    const availableWidth = window.innerWidth;
    const availableHeight = window.innerHeight - titleArea.offsetHeight - controlsArea.offsetHeight - 20; // タイトルとボタン、少しの余白

    // 元のアスペクト比 (800 / 400 = 2) を維持
    let newWidth = availableWidth;
    let newHeight = availableWidth / (BASE_CANVAS_WIDTH / BASE_CANVAS_HEIGHT);

    if (newHeight > availableHeight) {
        newHeight = availableHeight;
        newWidth = availableHeight * (BASE_CANVAS_WIDTH / BASE_CANVAS_HEIGHT);
    }

    // Canvasの描画サイズを更新 (内部解像度)
    canvas.width = BASE_CANVAS_WIDTH;
    canvas.height = BASE_CANVAS_HEIGHT;

    // Canvasの表示サイズを更新 (CSSで制御)
    gameArea.style.width = `${newWidth}px`;
    gameArea.style.height = `${newHeight}px`;

    // プレイヤーの位置をリセット
    player.x = BASE_CANVAS_WIDTH / 2;
    player.y = BASE_CANVAS_HEIGHT - GROUND_HEIGHT - player.height;
}

// ウィンドウのリサイズ時にゲーム画面もリサイズ
window.addEventListener('resize', resizeGame);
window.addEventListener('orientationchange', resizeGame); // 向き変更時にも対応


// --- ステージ設定 ---
function setupStage(stage) {
    player.x = BASE_CANVAS_WIDTH / 2;
    player.y = BASE_CANVAS_HEIGHT - GROUND_HEIGHT - player.height;
    player.dy = 0;
    player.jumpPower = 15;
    player.health = player.maxHealth; // 体力をリセット
    player.isInvincible = false;
    player.invincibleTimer = 0;
    player.isCrushed = false; // 潰された状態をリセット
    player.crushedTimer = 0;
    player.isFallingInHole = false; // 穴落ち状態をリセット
    player.fallingInHoleTimer = 0;
    
    cameraX = 0;
    obstacles = [];
    scenery = [];
    bloodEffects = []; // エフェクトをクリア
    burstEffects = []; // エフェクトをクリア
    currentFallingMeteors = 0; // 隕石カウントをリセット
    
    stageMessage = `ステージ${stage} START`;
    gameStatus = 'stageStart';

    // 2秒後にゲームプレイを開始
    setTimeout(() => {
        gameStatus = 'playing';
        stageMessage = '';
    }, 2000);

    // 背景の生成
    for (let i = 0; i < 50; i++) {
        const treeHeight = Math.random() * 60 + 30; // 高さ30～90の木 (少し低く)
        scenery.push({ type: 'tree', x: Math.random() * 5000, y: BASE_CANVAS_HEIGHT - GROUND_HEIGHT - treeHeight, height: treeHeight });
        scenery.push({ type: 'cloud', x: Math.random() * 5000, y: Math.random() * (BASE_CANVAS_HEIGHT / 2), width: Math.random() * 50 + 50 });
    }

    switch (stage) {
        case 1: // 隕石
            for (let i = 0; i < 20; i++) { // 隕石の数を20に
                obstacles.push({ type: 'meteor', x: 800 + i * 300, y: -Math.random() * 200 - 50, width: 40, height: 40, speed: Math.random() * 5 + 3, state: 'waiting' });
            }
            break;
        case 2: // 穴 + 隕石10個
            for (let i = 0; i < 10; i++) {
                obstacles.push({ type: 'hole', x: 1000 + i * 400 + Math.random() * 100, width: Math.random() * 50 + 80 });
            }
            // 後半に隕石10個追加
            for (let i = 0; i < 10; i++) {
                obstacles.push({ type: 'meteor', x: 3000 + i * 300, y: -Math.random() * 200 - 50, width: 40, height: 40, speed: Math.random() * 5 + 3, state: 'waiting' });
            }
            break;
        case 3: // 食べ物と岩がランダムに連結 + 隕石100個
            let currentX = 1200;
            const itemSpeed = -1.5; // 速度を半分に
            for (let i = 0; i < 100; i++) { // アイテムの数を2倍に
                if (Math.random() < 0.25) { // 岩を生成 (1/4の確率)
                    obstacles.push({ type: 'rock', x: currentX, y: BASE_CANVAS_HEIGHT - GROUND_HEIGHT - 50, width: 50, height: 50, speed: itemSpeed, taken: false }); // takenプロパティを追加
                    currentX += 50; // 岩の幅だけ進める
                } else { // 食べ物を生成 (3/4の確率)
                    obstacles.push({ type: 'food', x: currentX, y: BASE_CANVAS_HEIGHT - GROUND_HEIGHT - 40, width: 40, height: 40, speed: itemSpeed, taken: false });
                    currentX += 40; // 食べ物の幅だけ進める
                }
            }
            // 後半に隕石100個追加
            for (let i = 0; i < 100; i++) { // 隕石の数を100に
                obstacles.push({ type: 'meteor', x: 3000 + Math.random() * 5000, y: -Math.random() * 200 - 50, width: 40, height: 40, speed: (Math.random() * 5 + 3) * 1.5, state: 'waiting' }); // 速度を1.5倍に、X座標をばらばらに
            }
            break;
    }
}


// --- 入力ハンドラ ---
const keys = {
    right: false,
    left: false
};

function handleKeyDown(e) {
    if (e.code === 'ArrowRight') keys.right = true;
    if (e.code === 'ArrowLeft') keys.left = true;
    if (e.code === 'Space') handleJump();
}

function handleKeyUp(e) {
    if (e.code === 'ArrowRight') keys.right = false;
    if (e.code === 'ArrowLeft') keys.left = false;
}

function handleJump() {
     if (player.onGround && !player.isFallingInHole && !player.isCrushed) { // 演出中はジャンプ不可
        player.dy = -player.jumpPower;
        player.isJumping = true;
        player.onGround = false;
    }
}

// イベントリスナー
document.addEventListener('keydown', handleKeyDown);
document.addEventListener('keyup', handleKeyUp);
rightBtn.addEventListener('mousedown', () => keys.right = true);
rightBtn.addEventListener('mouseup', () => keys.right = false);
rightBtn.addEventListener('mouseleave', () => keys.right = false);
rightBtn.addEventListener('touchstart', (e) => { e.preventDefault(); keys.right = true; });
rightBtn.addEventListener('touchend', (e) => { e.preventDefault(); keys.right = false; });
leftBtn.addEventListener('mousedown', () => keys.left = true);
leftBtn.addEventListener('mouseup', () => keys.left = false);
leftBtn.addEventListener('mouseleave', () => keys.left = false);
leftBtn.addEventListener('touchstart', (e) => { e.preventDefault(); keys.left = true; });
leftBtn.addEventListener('touchend', (e) => { e.preventDefault(); keys.left = false; });
jumpBtn.addEventListener('click', handleJump);
jumpBtn.addEventListener('touchstart', (e) => { e.preventDefault(); handleJump(); });


// --- 更新処理 ---
function update() {
    // 演出中はゲームロジックを停止
    if (gameStatus !== 'playing' || player.isFallingInHole || player.isCrushed) {
        // Falling in hole animation update
        if (player.isFallingInHole) {
            player.fallingInHoleTimer--;
            player.y += 10; // Rapidly fall
            if (player.fallingInHoleTimer <= 0) {
                handleDeath(); // アニメーション終了後にゲームオーバー
            }
        }
        // Crushed animation update
        if (player.isCrushed) {
            player.crushedTimer--;
            // player.y += 2; // 潰れた表現で少し沈む
            if (player.crushedTimer <= 0) {
                player.isCrushed = false;
            }
        }
        return;
    }

    // 無敵タイマーの更新
    if (player.isInvincible) {
        player.invincibleTimer--;
        if (player.invincibleTimer <= 0) {
            player.isInvincible = false;
        }
    }

    // プレイヤーの左右移動（カメラの移動）
    if (keys.right || keys.left) {
        if (keys.right) {
            cameraX += player.dx;
        }
        if (keys.left) {
            cameraX -= player.dx;
        }
        if (player.onGround) {
            player.walkFrame++;
        }
    }

    // プレイヤーのジャンプと重力
    player.dy += GRAVITY;
    player.y += player.dy;

    // 地面との衝突判定
    if (player.y + player.height > BASE_CANVAS_HEIGHT - GROUND_HEIGHT) { // BASE_CANVAS_HEIGHTを使用
        player.y = BASE_CANVAS_HEIGHT - GROUND_HEIGHT - player.height; // BASE_CANVAS_HEIGHTを使用
        player.dy = 0;
        player.isJumping = false;
        player.onGround = true;
    } else {
        player.onGround = false;
    }
    
    // エフェクトの更新
    bloodEffects = bloodEffects.filter(effect => effect.timer > 0);
    bloodEffects.forEach(effect => effect.timer--);

    burstEffects = burstEffects.filter(effect => effect.timer > 0);
    burstEffects.forEach(effect => {
        effect.timer--;
        effect.radius += 1;
        effect.alpha -= 0.05;
    });


    // ステージごとの更新と衝突判定
    let stageCleared = false;
    currentFallingMeteors = 0; // 現在落下中の隕石数をリセット
    obstacles.forEach(obs => {
        if (obs.type === 'meteor' && obs.state === 'falling') {
            currentFallingMeteors++;
        }
    });


    obstacles.forEach((obs, index) => {
        switch (obs.type) {
            case 'meteor':
                if (obs.state === 'waiting' && cameraX > obs.x - BASE_CANVAS_WIDTH + 100 && currentFallingMeteors < 3) { // BASE_CANVAS_WIDTHを使用
                    obs.state = 'falling';
                    currentFallingMeteors++;
                }
                if (obs.state === 'falling') {
                    obs.y += obs.speed;
                    // 衝突判定
                    if (!player.isInvincible && isColliding(player, { ...obs, x: obs.x - cameraX })) {
                        player.health -= 2;
                        player.isCrushed = true; // 潰された演出開始
                        player.crushedTimer = ANIMATION_TIME; // 1秒間
                        player.isInvincible = true;
                        player.invincibleTimer = INVINCIBLE_TIME; // 無敵時間1秒
                        obs.state = 'hit'; // 衝突済みに
                        // currentFallingMeteors--; // 衝突したので数から減らす (フィルターで処理)
                        if (player.health <= 0) handleDeath();
                    }
                }
                // 画面外に出たら数から減らす
                if (obs.state === 'falling' && obs.y > BASE_CANVAS_HEIGHT) { // BASE_CANVAS_HEIGHTを使用
                    obs.state = 'gone'; // 完全に消えた
                    // currentFallingMeteors--; // フィルターで処理
                }
                break;

            case 'hole':
                let overHole = false;
                const holeScreenX = obs.x - cameraX;
                // プレイヤーの中心が穴に入ったら判定
                if (player.x + player.width / 2 > holeScreenX && player.x + player.width / 2 < holeScreenX + obs.width) {
                    overHole = true;
                }
                // 穴の上で地面の高さに達した場合、穴落ち演出開始
                if (overHole && player.y + player.height >= BASE_CANVAS_HEIGHT - GROUND_HEIGHT && !player.isFallingInHole) { // BASE_CANVAS_HEIGHTを使用
                    player.isFallingInHole = true;
                    player.fallingInHoleTimer = ANIMATION_TIME; // 1秒間
                }
                break;

            case 'rock':
                if (obs.taken) break; // 既にぶつかった岩は処理しない
                obs.x += obs.speed; // アイテムが転がる
                // 衝突判定
                if (!player.isInvincible && isColliding(player, { ...obs, x: obs.x - cameraX })) {
                    player.health -= 2; // 体力2減少に
                    player.isInvincible = true;
                    player.invincibleTimer = INVINCIBLE_TIME; // 無敵時間1秒
                    obs.taken = true; // 衝突済みに
                    bloodEffects.push({ x: player.x + player.width / 2, y: player.y + player.height / 2, timer: 30 }); // 血しぶきエフェクト
                    if (player.health <= 0) handleDeath();
                }
                break;

            case 'food':
                if (obs.taken) break; // 既に食べた食べ物は処理しない
                obs.x += obs.speed; // アイテムが転がる
                // 衝突判定
                if (isColliding(player, { ...obs, x: obs.x - cameraX })) {
                    if(player.health < player.maxHealth) {
                        player.health += 1;
                    }
                    obs.taken = true; // 食べた
                    burstEffects.push({ x: obs.x - cameraX + obs.width / 2, y: obs.y + obs.height / 2, timer: 30, radius: 0, alpha: 1 }); // 弾けるエフェクト
                }
                break;
        }
    });

    // 衝突済みの岩、消えた隕石、食べた食べ物を配列から除外
    obstacles = obstacles.filter(obs => {
        if (obs.type === 'rock' && obs.taken) return false;
        if (obs.type === 'meteor' && (obs.state === 'hit' || obs.state === 'gone')) return false;
        if (obs.type === 'food' && obs.taken) return false;
        return true;
    });


    // クリア判定
    switch (currentStage) {
        case 1: if (cameraX + BASE_CANVAS_WIDTH / 2 >= GOAL_X_STAGE1) stageCleared = true; break; // 旗が真ん中に来たらクリア
        case 2: if (cameraX + BASE_CANVAS_WIDTH / 2 >= GOAL_X_STAGE2) stageCleared = true; break; // 旗が真ん中に来たらクリア
        case 3: if (cameraX + BASE_CANVAS_WIDTH / 2 >= GOAL_X_STAGE3) stageCleared = true; break; // 旗が真ん中に来たらクリア
    }


    if (stageCleared) {
        if (currentStage < 3) {
            stageMessage = `ステージ${currentStage}クリア`;
            gameStatus = 'stageClear';
            setTimeout(() => {
                currentStage++;
                setupStage(currentStage);
            }, 2000);
        } else {
            stageMessage = 'おめでとう！ゲームクリアだよ';
            gameStatus = 'finalClear';
        }
    }
}

function isColliding(rect1, rect2) {
    // プレイヤーの足元を少し上にすることで、オブジェクトに乗りやすくする
    const playerFeetOffset = 5; 
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y + playerFeetOffset < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
}

function handleDeath() {
    stageMessage = 'ミス！最初からやり直し';
    gameStatus = 'gameOver';
    setTimeout(() => {
        setupStage(currentStage);
    }, 2000);
}

// ゴール旗を描画する関数
function drawGoalFlag(goalX) {
    const flagHeight = 80;
    const poleHeight = 100;
    const poleWidth = 5;

    const screenX = goalX - cameraX;
    const poleY = BASE_CANVAS_HEIGHT - GROUND_HEIGHT - poleHeight; // BASE_CANVAS_HEIGHTを使用
    const flagY = poleY;

    // 旗竿
    ctx.fillStyle = '#8B4513'; // 茶色
    ctx.fillRect(screenX, poleY, poleWidth, poleHeight);

    // 旗
    ctx.fillStyle = 'white'; // 白
    ctx.beginPath();
    ctx.moveTo(screenX + poleWidth, flagY);
    ctx.lineTo(screenX + poleWidth, flagY + flagHeight / 2);
    ctx.lineTo(screenX + poleWidth + 30, flagY + flagHeight / 4); // flagWidthを固定値に
    ctx.fill();

    ctx.strokeStyle = 'black';
    ctx.lineWidth = 1;
    ctx.stroke();
}


// --- 描画処理 ---
let frameCount = 0; // 点滅アニメーション用
function draw() {
    frameCount++;

    ctx.clearRect(0, 0, BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHT); // BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHTを使用
    ctx.fillStyle = '#87CEEB';
    ctx.fillRect(0, 0, BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHT); // BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHTを使用

    ctx.fillStyle = '#228B22';
    ctx.fillRect(0, BASE_CANVAS_HEIGHT - GROUND_HEIGHT, BASE_CANVAS_WIDTH, GROUND_HEIGHT); // BASE_CANVAS_HEIGHTを使用

    scenery.forEach(item => {
        const screenX = item.x - cameraX * (item.type === 'cloud' ? 0.2 : 0.8);
        if (screenX > -100 && screenX < BASE_CANVAS_WIDTH + 100) { // BASE_CANVAS_WIDTHを使用
             if (item.type === 'tree') {
                ctx.fillStyle = '#8B4513'; ctx.fillRect(screenX, item.y, 10, item.height);
                ctx.fillStyle = 'green'; ctx.beginPath(); ctx.arc(screenX + 5, item.y, 20, 0, Math.PI * 2); ctx.fill();
            } else if (item.type === 'cloud') {
                ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(screenX, item.y, item.width / 2, 0, Math.PI * 2); ctx.arc(screenX + item.width / 2, item.y, item.width / 2, 0, Math.PI * 2); ctx.fill();
            }
        }
    });

    // オブジェクトの描画
    obstacles.forEach(obs => {
        if ((obs.type === 'food' && obs.taken) || (obs.type === 'rock' && obs.taken) || (obs.type === 'meteor' && (obs.state === 'hit' || obs.state === 'gone'))) return; 

        const screenX = obs.x - cameraX;
        if (screenX > -obs.width && screenX < BASE_CANVAS_WIDTH) { // BASE_CANVAS_WIDTHを使用
            switch (obs.type) {
                case 'meteor':
                    if (obs.state === 'falling') {
                        // 燃えるエフェクト
                        ctx.fillStyle = `rgba(255, ${165 + Math.sin(frameCount * 0.2) * 90}, 0, 0.8)`; // オレンジ～黄色に点滅
                        ctx.beginPath();
                        ctx.arc(screenX + obs.width / 2, obs.y + obs.height / 2, obs.width / 2 + 5, 0, Math.PI * 2); // 少し大きく描画
                        ctx.fill();

                        ctx.fillStyle = '#E63946'; // 赤い隕石本体
                        ctx.beginPath();
                        ctx.arc(screenX + obs.width / 2, obs.y + obs.height / 2, obs.width / 2, 0, Math.PI * 2);
                        ctx.fill();

                        // 燃えカス
                        for(let i = 0; i < 3; i++) {
                            ctx.fillStyle = `rgba(255, 100, 0, ${0.5 - i * 0.1})`;
                            ctx.beginPath();
                            ctx.arc(screenX + obs.width / 2 - (obs.speed * 2) + Math.random() * 10 - 5, obs.y + obs.height / 2 + (obs.speed * 2) + Math.random() * 10 - 5, Math.random() * 3 + 1, 0, Math.PI * 2); // random*5 -> random*3+1
                            ctx.fill();
                        }
                    }
                    break;
                case 'hole':
                    ctx.fillStyle = 'black'; ctx.fillRect(screenX, BASE_CANVAS_HEIGHT - GROUND_HEIGHT, obs.width, GROUND_HEIGHT); // BASE_CANVAS_HEIGHTを使用
                    break;
                case 'rock':
                    ctx.fillStyle = '#A9A9A9'; ctx.beginPath(); ctx.arc(screenX + obs.width / 2, obs.y + obs.height / 2, obs.width / 2, 0, Math.PI * 2); ctx.fill();
                    break;
                case 'food':
                    ctx.fillStyle = 'orange'; ctx.beginPath(); ctx.arc(screenX + obs.width / 2, obs.y + obs.height / 2, obs.width / 2, 0, Math.PI * 2); ctx.fill();
                    break;
            }
        }
    });
    
    // プレイヤーの描画（棒人間）
    const p = player;
    if (player.isFallingInHole) {
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3;
        // 頭
        ctx.beginPath();
        ctx.arc(p.x + p.width / 2, p.y + 10, 7, 0, Math.PI * 2);
        ctx.stroke();
        // 体 (細長く)
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2, p.y + 17);
        ctx.lineTo(p.x + p.width / 2, p.y + 35); // 体を少し伸ばす
        ctx.stroke();
        // 腕 (だらんと)
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2, p.y + 20); // 少し上に
        ctx.lineTo(p.x - 5, p.y + 30);
        ctx.moveTo(p.x + p.width / 2, p.y + 20); // 少し上に
        ctx.lineTo(p.x + p.width + 5, p.y + 30);
        ctx.stroke();
        // 脚 (だらんと)
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2, p.y + 35);
        ctx.lineTo(p.x - 5, p.y + p.height + 10);
        ctx.moveTo(p.x + p.width / 2, p.y + 35);
        ctx.lineTo(p.x + p.width + 5, p.y + p.height + 10);
        ctx.stroke();
    } else if (player.isCrushed) {
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3;
        // 頭 (横向き)
        ctx.beginPath();
        ctx.arc(p.x + p.width / 2, p.y + p.height - 5, 7, 0, Math.PI * 2);
        ctx.stroke();
        // 体 (横向き)
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2 - 10, p.y + p.height - 5);
        ctx.lineTo(p.x + p.width / 2 + 10, p.y + p.height - 5);
        ctx.stroke();
        // 腕 (潰れた感じ)
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2 - 5, p.y + p.height - 5);
        ctx.lineTo(p.x + p.width / 2 - 15, p.y + p.height + 5);
        ctx.moveTo(p.x + p.width / 2 + 5, p.y + p.height - 5);
        ctx.lineTo(p.x + p.width / 2 + 15, p.y + p.height + 5);
        ctx.stroke();
        // 脚 (潰れた感じ)
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2 - 5, p.y + p.height);
        ctx.lineTo(p.x + p.width / 2 - 15, p.y + p.height);
        ctx.moveTo(p.x + p.width / 2 + 5, p.y + p.height);
        ctx.lineTo(p.x + p.width / 2 + 15, p.y + p.height);
        ctx.stroke();

    } else if (!player.isInvincible || frameCount % 10 < 5) { // 通常描画 or 無敵点滅
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 3;
        // 頭
        ctx.beginPath();
        ctx.arc(p.x + p.width / 2, p.y + 10, 7, 0, Math.PI * 2);
        ctx.stroke();
        // 体
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2, p.y + 17);
        ctx.lineTo(p.x + p.width / 2, p.y + 30);
        ctx.stroke();
        
        // 腕のアニメーション
        if (p.onGround) { // 地上にいる
            ctx.beginPath();
            ctx.moveTo(p.x + p.width / 2, p.y + 20); // 少し上に
            ctx.lineTo(p.x, p.y + 35);
            ctx.moveTo(p.x + p.width / 2, p.y + 20); // 少し上に
            ctx.lineTo(p.x + p.width, p.y + 35);
            ctx.stroke();
        } else { // 空中にいる (ジャンプ中)
            ctx.beginPath();
            ctx.moveTo(p.x + p.width / 2, p.y + 20); // 少し上に
            ctx.lineTo(p.x, p.y + 15);
            ctx.moveTo(p.x + p.width / 2, p.y + 20); // 少し上に
            ctx.lineTo(p.x + p.width, p.y + 15);
            ctx.stroke();
        }

        // 脚のアニメーション
        let legOffset = 0;
        if (p.onGround && (keys.left || keys.right)) {
            legOffset = Math.sin(p.walkFrame * 0.4) * 8;
        }
        ctx.beginPath();
        ctx.moveTo(p.x + p.width / 2, p.y + 30);
        ctx.lineTo(p.x + legOffset, p.y + p.height);
        ctx.moveTo(p.x + p.width / 2, p.y + 30);
        ctx.lineTo(p.x + p.width - legOffset, p.y + p.height);
        ctx.stroke();
    }

    // 血しぶきエフェクトの描画
    bloodEffects.forEach(effect => {
        ctx.fillStyle = `rgba(255, 0, 0, ${effect.timer / 30})`; // フェードアウト
        for (let i = 0; i < 5; i++) { // 複数の小さな丸で表現
            ctx.beginPath();
            ctx.arc(effect.x + Math.random() * 10 - 5, effect.y + Math.random() * 10 - 5, Math.random() * 3 + 2, 0, Math.PI * 2);
            ctx.fill();
        }
    });

    // 弾けるエフェクトの描画
    burstEffects.forEach(effect => {
        ctx.fillStyle = `rgba(255, 165, 0, ${effect.alpha})`; // オレンジ色でフェードアウト
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.radius, 0, Math.PI * 2); // 拡大しながらフェード
        ctx.fill();
    });


    // 体力描画
    for (let i = 0; i < player.health; i++) {
        ctx.fillStyle = 'red';
        ctx.beginPath();
        let x = 20 + i * 35;
        let y = 30;
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x, y - 10, x - 15, y - 10, x - 15, y);
        ctx.bezierCurveTo(x - 15, y + 5, x, y + 15, x, y + 20);
        ctx.bezierCurveTo(x, y + 15, x + 15, y + 5, x + 15, y);
        ctx.bezierCurveTo(x + 15, y - 10, x, y - 10, x, y);
        ctx.fill();
    }

    // ゴール旗の描画
    if (currentStage === 1) drawGoalFlag(GOAL_X_STAGE1);
    if (currentStage === 2) drawGoalFlag(GOAL_X_STAGE2);
    if (currentStage === 3) drawGoalFlag(GOAL_X_STAGE3);

    // メッセージの表示
    if (gameStatus !== 'playing') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHT); // BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHTを使用
        ctx.fillStyle = 'white';
        ctx.font = '40px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(stageMessage, BASE_CANVAS_WIDTH / 2, BASE_CANVAS_HEIGHT / 2); // BASE_CANVAS_WIDTH, BASE_CANVAS_HEIGHTを使用
    }
}

// --- ゲームループ ---
function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

// ゲーム開始
setupStage(currentStage);
resizeGame(); // 初期リサイズ
gameLoop();