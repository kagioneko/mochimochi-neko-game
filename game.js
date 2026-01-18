/**
 * もちもち猫ゲーム - メインゲームロジック
 * スイカゲーム風の物理パズル
 */

// Matter.js モジュール
const { Engine, Render, Runner, Bodies, Body, Composite, Events, Mouse, MouseConstraint } = Matter;

// ゲーム設定
const CONFIG = {
    width: 400,
    height: 500,
    wallThickness: 20,
    dropZoneHeight: 80,
    gameOverLine: 100,
    dropCooldown: 500, // ミリ秒
};

// 猫の種類（6段階）- サイズマシマシ！透過PNG対応！
const CAT_TYPES = [
    { name: 'こねこミニ', image: 'image/kodomo.png', radius: 25, score: 1 },
    { name: 'こねこ', image: 'image/kodomo.png', radius: 38, score: 3 },
    { name: 'ねこミニ', image: 'image/otona.png', radius: 50, score: 6 },
    { name: 'ねこ', image: 'image/otona.png', radius: 62, score: 10 },
    { name: 'ざぶとんミニ', image: 'image/zabuton.png', radius: 75, score: 20 },
    { name: 'ざぶとん大王', image: 'image/zabuton.png', radius: 90, score: 35 },
];

// ゲーム状態
let engine, render, runner;
let score = 0;
let nextCatIndex = 0;
let currentDropX = CONFIG.width / 2;
let canDrop = true;
let isGameOver = false;
let catImages = {};
let cats = [];

/**
 * 画像をプリロード
 */
async function preloadImages() {
    const promises = CAT_TYPES.map(cat => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                catImages[cat.image] = img;
                resolve();
            };
            img.onerror = reject;
            img.src = cat.image;
        });
    });
    await Promise.all(promises);
}

/**
 * ゲーム初期化
 */
async function initGame() {
    await preloadImages();

    // 物理エンジン作成
    engine = Engine.create();
    engine.gravity.y = 1;

    // レンダラー作成
    const canvas = document.getElementById('game-canvas');
    render = Render.create({
        canvas: canvas,
        engine: engine,
        options: {
            width: CONFIG.width,
            height: CONFIG.height,
            wireframes: false,
            background: 'transparent',
        }
    });

    // 壁を作成
    createWalls();

    // イベントリスナー設定
    setupEventListeners();

    // 衝突イベント
    Events.on(engine, 'collisionStart', handleCollision);

    // カスタムレンダリング
    Events.on(render, 'afterRender', customRender);

    // ゲームオーバーチェック
    Events.on(engine, 'afterUpdate', checkGameOver);

    // 次の猫を設定
    setNextCat();

    // 進化チェーン表示
    renderEvolutionChain();

    // エンジン開始
    runner = Runner.create();
    Runner.run(runner, engine);
    Render.run(render);

    updatePreview();
}

/**
 * 壁を作成
 */
function createWalls() {
    const wallOptions = {
        isStatic: true,
        render: {
            fillStyle: '#ffb380',
        },
        friction: 0.3,
        restitution: 0.2,
    };

    // 左壁
    const leftWall = Bodies.rectangle(
        CONFIG.wallThickness / 2,
        CONFIG.height / 2 + CONFIG.dropZoneHeight / 2,
        CONFIG.wallThickness,
        CONFIG.height - CONFIG.dropZoneHeight,
        wallOptions
    );

    // 右壁
    const rightWall = Bodies.rectangle(
        CONFIG.width - CONFIG.wallThickness / 2,
        CONFIG.height / 2 + CONFIG.dropZoneHeight / 2,
        CONFIG.wallThickness,
        CONFIG.height - CONFIG.dropZoneHeight,
        wallOptions
    );

    // 底
    const floor = Bodies.rectangle(
        CONFIG.width / 2,
        CONFIG.height - CONFIG.wallThickness / 2,
        CONFIG.width,
        CONFIG.wallThickness,
        wallOptions
    );

    Composite.add(engine.world, [leftWall, rightWall, floor]);
}

/**
 * イベントリスナー設定
 */
function setupEventListeners() {
    const canvas = document.getElementById('game-canvas');

    // マウス/タッチ移動
    canvas.addEventListener('mousemove', (e) => {
        if (isGameOver) return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = CONFIG.width / rect.width;
        currentDropX = (e.clientX - rect.left) * scaleX;
        currentDropX = Math.max(CONFIG.wallThickness + 30, Math.min(CONFIG.width - CONFIG.wallThickness - 30, currentDropX));
        updatePreview();
    });

    canvas.addEventListener('touchmove', (e) => {
        if (isGameOver) return;
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const scaleX = CONFIG.width / rect.width;
        currentDropX = (e.touches[0].clientX - rect.left) * scaleX;
        currentDropX = Math.max(CONFIG.wallThickness + 30, Math.min(CONFIG.width - CONFIG.wallThickness - 30, currentDropX));
        updatePreview();
    }, { passive: false });

    // クリック/タップで落とす
    canvas.addEventListener('click', dropCat);
    canvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        dropCat();
    });

    // リスタートボタン
    document.getElementById('restart-btn').addEventListener('click', restartGame);
}

/**
 * 猫を落とす
 */
function dropCat() {
    if (!canDrop || isGameOver) return;

    const catType = CAT_TYPES[nextCatIndex];
    const cat = createCat(currentDropX, CONFIG.dropZoneHeight - 20, nextCatIndex);

    Composite.add(engine.world, cat);
    cats.push(cat);

    // クールダウン
    canDrop = false;
    setTimeout(() => {
        canDrop = true;
    }, CONFIG.dropCooldown);

    // 次の猫を設定
    setNextCat();
    updatePreview();
}

/**
 * 猫を作成
 */
function createCat(x, y, typeIndex) {
    const catType = CAT_TYPES[typeIndex];

    const cat = Bodies.circle(x, y, catType.radius, {
        restitution: 0.3, // 弾性（もちもち感）
        friction: 0.5,
        frictionAir: 0.01,
        density: 0.001,
        render: {
            fillStyle: 'transparent', // 透明にしてカスタム描画を使用
            strokeStyle: 'transparent',
            lineWidth: 0,
        },
        label: `cat_${typeIndex}`,
    });

    cat.catTypeIndex = typeIndex;

    return cat;
}

/**
 * 衝突処理
 */
function handleCollision(event) {
    const pairs = event.pairs;

    for (const pair of pairs) {
        const bodyA = pair.bodyA;
        const bodyB = pair.bodyB;

        // 両方が猫かチェック
        if (bodyA.label?.startsWith('cat_') && bodyB.label?.startsWith('cat_')) {
            // 同じタイプかチェック
            if (bodyA.catTypeIndex === bodyB.catTypeIndex) {
                const typeIndex = bodyA.catTypeIndex;

                // 最大レベルでなければ合体
                if (typeIndex < CAT_TYPES.length - 1) {
                    mergeCats(bodyA, bodyB, typeIndex);
                }
            }
        }
    }
}

/**
 * 猫を合体
 */
function mergeCats(catA, catB, typeIndex) {
    // 既に削除済みかチェック
    if (!cats.includes(catA) || !cats.includes(catB)) return;

    // 中間点を計算
    const midX = (catA.position.x + catB.position.x) / 2;
    const midY = (catA.position.y + catB.position.y) / 2;

    // 古い猫を削除
    Composite.remove(engine.world, catA);
    Composite.remove(engine.world, catB);
    cats = cats.filter(c => c !== catA && c !== catB);

    // 新しい猫を作成
    const newTypeIndex = typeIndex + 1;
    const newCat = createCat(midX, midY, newTypeIndex);

    Composite.add(engine.world, newCat);
    cats.push(newCat);

    // スコア加算
    score += CAT_TYPES[newTypeIndex].score;
    updateScore();

    // もちもち合体エフェクト（ぷにぷに感強化！）
    newCat.mochiAnimation = {
        phase: 0,
        active: true,
    };

    // フェーズ1: ぐにゅっと縮む
    Body.scale(newCat, 0.6, 1.4);

    setTimeout(() => {
        if (!cats.includes(newCat)) return;
        // フェーズ2: びよ〜んと広がる
        Body.scale(newCat, 1 / 0.6 * 1.5, 1 / 1.4 * 0.7);

        setTimeout(() => {
            if (!cats.includes(newCat)) return;
            // フェーズ3: ぷるぷる戻る
            Body.scale(newCat, 1 / 1.5 * 1.15, 1 / 0.7 * 1.1);

            setTimeout(() => {
                if (!cats.includes(newCat)) return;
                // フェーズ4: 最終調整
                Body.scale(newCat, 1 / 1.15 * 0.95, 1 / 1.1 * 1.05);

                setTimeout(() => {
                    if (!cats.includes(newCat)) return;
                    // 元のサイズに戻す
                    Body.scale(newCat, 1 / 0.95, 1 / 1.05);
                    newCat.mochiAnimation = null;
                }, 80);
            }, 80);
        }, 100);
    }, 100);
}

/**
 * 次の猫を設定（ランダム、ただし小さい猫が出やすい）
 */
function setNextCat() {
    // 最初の3種類からランダムに選ぶ（小さい猫優先）
    const weights = [4, 3, 2]; // こねこミニ、こねこ、ねこミニ
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let random = Math.random() * totalWeight;

    for (let i = 0; i < weights.length; i++) {
        random -= weights[i];
        if (random <= 0) {
            nextCatIndex = i;
            break;
        }
    }

    updateNextPreview();
}

/**
 * プレビュー更新
 */
function updatePreview() {
    const previewCat = document.getElementById('preview-cat');
    const catType = CAT_TYPES[nextCatIndex];
    const size = catType.radius * 2;

    previewCat.innerHTML = `<img src="${catType.image}" style="width: ${size}px; height: ${size}px; border-radius: 50%;">`;
    previewCat.style.left = `${(currentDropX / CONFIG.width) * 100}%`;

    const guideLine = document.querySelector('.guide-line');
    if (guideLine) {
        guideLine.style.left = `${(currentDropX / CONFIG.width) * 100}%`;
    }
}

/**
 * 次の猫プレビュー更新
 */
function updateNextPreview() {
    const preview = document.getElementById('next-preview');
    const catType = CAT_TYPES[nextCatIndex];
    preview.innerHTML = `<img src="${catType.image}" style="width: 40px; height: 40px; border-radius: 50%;">`;
}

/**
 * スコア更新
 */
function updateScore() {
    document.getElementById('score').textContent = score;
}

/**
 * ゲームオーバーチェック
 */
function checkGameOver() {
    if (isGameOver) return;

    for (const cat of cats) {
        // 猫が上部のゲームオーバーラインを超えていて、落ち着いている場合
        if (cat.position.y < CONFIG.gameOverLine && Math.abs(cat.velocity.y) < 0.5) {
            // 少し待ってから再チェック（一瞬超えただけの場合を除外）
            setTimeout(() => {
                if (!isGameOver && cat.position.y < CONFIG.gameOverLine) {
                    gameOver();
                }
            }, 1000);
            break;
        }
    }
}

/**
 * ゲームオーバー
 */
function gameOver() {
    isGameOver = true;
    document.getElementById('final-score').textContent = score;
    document.getElementById('game-over-modal').classList.add('active');
}

/**
 * ゲーム再スタート
 */
function restartGame() {
    // 全ての猫を削除
    for (const cat of cats) {
        Composite.remove(engine.world, cat);
    }
    cats = [];

    // 状態リセット
    score = 0;
    isGameOver = false;
    canDrop = true;
    currentDropX = CONFIG.width / 2;

    updateScore();
    setNextCat();
    updatePreview();

    document.getElementById('game-over-modal').classList.remove('active');
}

/**
 * カスタムレンダリング（猫の画像を円形に描画）
 */
function customRender() {
    const ctx = render.context;

    for (const cat of cats) {
        const catType = CAT_TYPES[cat.catTypeIndex];
        const img = catImages[catType.image];

        if (img) {
            ctx.save();
            ctx.translate(cat.position.x, cat.position.y);
            ctx.rotate(cat.angle);

            // 円形クリッピング
            ctx.beginPath();
            ctx.arc(0, 0, catType.radius, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();

            // 画像描画
            ctx.drawImage(
                img,
                -catType.radius,
                -catType.radius,
                catType.radius * 2,
                catType.radius * 2
            );

            ctx.restore();
        }
    }
}

/**
 * 進化チェーン表示
 */
function renderEvolutionChain() {
    const container = document.getElementById('evolution-chain');
    let html = '';

    for (let i = 0; i < CAT_TYPES.length; i++) {
        const cat = CAT_TYPES[i];
        const size = 20 + i * 5;
        html += `<img class="cat-icon" src="${cat.image}" style="width: ${size}px; height: ${size}px; border-radius: 50%;" title="${cat.name}">`;
        if (i < CAT_TYPES.length - 1) {
            html += '<span class="arrow">→</span>';
        }
    }

    container.innerHTML = html;
}

// ゲーム開始
initGame();
