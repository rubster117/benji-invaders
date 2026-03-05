const STATE = { MENU: 'MENU', PLAYING: 'PLAYING', GAME_OVER: 'GAME_OVER', WIN: 'WIN' };

const CANVAS_W = 800;
const CANVAS_H = 600;
const ENEMY_COLS = 11;
const ENEMY_ROWS = 5;
const ENEMY_W = 48;
const ENEMY_H = 40;
const ENEMY_PAD_X = 14;
const ENEMY_PAD_Y = 16;
const FORMATION_TOP = 60;
const FORMATION_LEFT = 60;

// Points per row (top row = index 0 = most points)
const ROW_POINTS = [30, 20, 20, 10, 10];

class Bullet {
  constructor(x, y, speed, isEnemy) {
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.isEnemy = isEnemy;
    this.w = isEnemy ? 4 : 3;
    this.h = isEnemy ? 12 : 16;
    this.alive = true;
  }

  update() {
    this.y += this.speed;
    if (this.y < -this.h || this.y > CANVAS_H + this.h) this.alive = false;
  }

  draw(ctx) {
    if (this.isEnemy) {
      ctx.fillStyle = '#ff4444';
      ctx.shadowColor = '#ff0000';
      ctx.shadowBlur = 8;
      ctx.fillRect(this.x - this.w / 2, this.y, this.w, this.h);
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = '#00ffff';
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur = 10;
      ctx.fillRect(this.x - this.w / 2, this.y, this.w, this.h);
      ctx.shadowBlur = 0;
    }
  }
}

class Player {
  constructor() {
    this.w = 50;
    this.h = 30;
    this.x = CANVAS_W / 2 - this.w / 2;
    this.y = CANVAS_H - 60;
    this.speed = 5;
    this.lives = 3;
    this.bullets = [];
    this.isInvincible = false;
    this.invincibleTimer = 0;
    this.invincibleDuration = 120; // frames
    this.blinkTimer = 0;
    this.visible = true;
    this.shootCooldown = 0;
  }

  reset() {
    this.x = CANVAS_W / 2 - this.w / 2;
    this.y = CANVAS_H - 60;
    this.isInvincible = true;
    this.invincibleTimer = this.invincibleDuration;
    this.bullets = [];
  }

  move(keys) {
    if ((keys['ArrowLeft'] || keys['a']) && this.x > 0) {
      this.x -= this.speed;
    }
    if ((keys['ArrowRight'] || keys['d']) && this.x + this.w < CANVAS_W) {
      this.x += this.speed;
    }
  }

  shoot(keys) {
    if (this.shootCooldown > 0) {
      this.shootCooldown--;
      return;
    }
    if (keys[' '] || keys['ArrowUp']) {
      this.bullets.push(new Bullet(this.x + this.w / 2, this.y, -10, false));
      this.shootCooldown = 15;
    }
  }

  hit() {
    if (this.isInvincible) return false;
    this.lives--;
    this.isInvincible = true;
    this.invincibleTimer = this.invincibleDuration;
    this.reset();
    return true;
  }

  update(keys) {
    this.move(keys);
    this.shoot(keys);

    if (this.isInvincible) {
      this.invincibleTimer--;
      this.blinkTimer++;
      this.visible = Math.floor(this.blinkTimer / 6) % 2 === 0;
      if (this.invincibleTimer <= 0) {
        this.isInvincible = false;
        this.visible = true;
        this.blinkTimer = 0;
      }
    }

    this.bullets = this.bullets.filter(b => b.alive);
    this.bullets.forEach(b => b.update());
  }

  draw(ctx) {
    if (!this.visible) return;

    const x = this.x;
    const y = this.y;
    const w = this.w;
    const h = this.h;

    ctx.save();
    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 12;

    // Ship body
    ctx.fillStyle = '#00ff88';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);           // nose
    ctx.lineTo(x + w, y + h);           // bottom-right
    ctx.lineTo(x + w * 0.65, y + h - 8); // notch right
    ctx.lineTo(x + w / 2, y + h);       // bottom center
    ctx.lineTo(x + w * 0.35, y + h - 8); // notch left
    ctx.lineTo(x, y + h);               // bottom-left
    ctx.closePath();
    ctx.fill();

    // Cockpit
    ctx.fillStyle = '#004422';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h * 0.5, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    this.bullets.forEach(b => b.draw(ctx));
  }
}

class EnemyFormation {
  constructor(benjiImage) {
    this.benjiImage = benjiImage;
    this.enemies = [];
    this.direction = 1; // 1=right, -1=left
    this.baseSpeed = 4.0;
    this.speed = this.baseSpeed;
    this.moveTimer = 0;
    this.moveInterval = 40; // frames between moves
    this.stepDown = 20;
    this.bullets = [];
    this.shootTimer = 0;
    this.shootInterval = 90; // frames between enemy shots
    this.totalEnemies = ENEMY_COLS * ENEMY_ROWS;
    this.aliveCount = this.totalEnemies;
    this.animFrame = 0;
    this.animTimer = 0;

    this._buildFormation();
  }

  _buildFormation() {
    for (let row = 0; row < ENEMY_ROWS; row++) {
      this.enemies[row] = [];
      for (let col = 0; col < ENEMY_COLS; col++) {
        this.enemies[row][col] = {
          x: FORMATION_LEFT + col * (ENEMY_W + ENEMY_PAD_X),
          y: FORMATION_TOP + row * (ENEMY_H + ENEMY_PAD_Y),
          row,
          col,
          alive: true,
          points: ROW_POINTS[row],
          hitFlash: 0
        };
      }
    }
  }

  getAliveEnemies() {
    return this.enemies.flat().filter(e => e.alive);
  }

  getBottomEnemyPerColumn() {
    const bottom = [];
    for (let col = 0; col < ENEMY_COLS; col++) {
      for (let row = ENEMY_ROWS - 1; row >= 0; row--) {
        if (this.enemies[row][col].alive) {
          bottom.push(this.enemies[row][col]);
          break;
        }
      }
    }
    return bottom;
  }

  update() {
    this.aliveCount = this.getAliveEnemies().length;
    if (this.aliveCount === 0) return;

    // Speed scales as enemies die
    const speedMultiplier = 1 + (this.totalEnemies - this.aliveCount) / this.totalEnemies * 2.5;
    this.moveInterval = Math.max(6, Math.floor(40 / speedMultiplier));

    // Animate sprite
    this.animTimer++;
    if (this.animTimer >= 30) {
      this.animTimer = 0;
      this.animFrame = 1 - this.animFrame;
    }

    // Move enemies
    this.moveTimer++;
    if (this.moveTimer >= this.moveInterval) {
      this.moveTimer = 0;
      this._moveStep();
    }

    // Enemy shooting
    this.shootTimer++;
    if (this.shootTimer >= this.shootInterval) {
      this.shootTimer = 0;
      this._enemyShoot();
    }

    // Flash timers
    this.enemies.flat().forEach(e => {
      if (e.hitFlash > 0) e.hitFlash--;
    });

    // Update bullets
    this.bullets = this.bullets.filter(b => b.alive);
    this.bullets.forEach(b => b.update());
  }

  _moveStep() {
    const alive = this.getAliveEnemies();

    // Check if any enemy would go out of bounds
    let hitRight = false;
    let hitLeft = false;
    alive.forEach(e => {
      if (e.x + ENEMY_W + this.speed * this.direction > CANVAS_W - 20) hitRight = true;
      if (e.x + this.speed * this.direction < 20) hitLeft = true;
    });

    if ((this.direction === 1 && hitRight) || (this.direction === -1 && hitLeft)) {
      // Move down and flip
      alive.forEach(e => { e.y += this.stepDown; });
      this.direction *= -1;
    } else {
      alive.forEach(e => { e.x += this.speed * this.direction; });
    }
  }

  _enemyShoot() {
    const shooters = this.getBottomEnemyPerColumn();
    if (shooters.length === 0) return;
    const shooter = shooters[Math.floor(Math.random() * shooters.length)];
    this.bullets.push(new Bullet(
      shooter.x + ENEMY_W / 2,
      shooter.y + ENEMY_H,
      6,
      true
    ));
  }

  draw(ctx) {
    const alive = this.getAliveEnemies();
    alive.forEach(e => {
      ctx.save();

      if (e.hitFlash > 0) {
        // Draw with red tint on flash
        ctx.globalAlpha = 0.85;
      }

      if (this.benjiImage) {
        if (e.hitFlash > 0) {
          // Draw colored overlay for hit
          ctx.drawImage(this.benjiImage, e.x, e.y, ENEMY_W, ENEMY_H);
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = 'rgba(255, 0, 0, 0.6)';
          ctx.fillRect(e.x, e.y, ENEMY_W, ENEMY_H);
        } else {
          ctx.drawImage(this.benjiImage, e.x, e.y, ENEMY_W, ENEMY_H);
        }
      } else {
        // Fallback: orange square with eyes
        ctx.fillStyle = e.hitFlash > 0 ? '#ff2200' : '#ff8800';
        ctx.fillRect(e.x, e.y, ENEMY_W, ENEMY_H);
        ctx.fillStyle = '#000';
        ctx.fillRect(e.x + 8, e.y + 10, 8, 8);
        ctx.fillRect(e.x + 32, e.y + 10, 8, 8);
        ctx.fillStyle = '#fff';
        ctx.fillRect(e.x + 9, e.y + 11, 4, 4);
        ctx.fillRect(e.x + 33, e.y + 11, 4, 4);
      }

      ctx.restore();
    });

    this.bullets.forEach(b => b.draw(ctx));
  }
}

class Shield {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.bs = 6; // block size
    this.cols = 12;
    this.rows = 6;
    // Build blocks: notch cut out at bottom-center (rows 4-5, cols 4-7)
    this.blocks = [];
    for (let r = 0; r < this.rows; r++) {
      this.blocks[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const isNotch = r >= this.rows - 2 && c >= 4 && c <= 7;
        this.blocks[r][c] = !isNotch;
      }
    }
  }

  hitTest(bx, by) {
    const col = Math.floor((bx - this.x) / this.bs);
    const row = Math.floor((by - this.y) / this.bs);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
    if (this.blocks[row][col]) {
      this.blocks[row][col] = false;
      return true;
    }
    return false;
  }

  draw(ctx) {
    ctx.fillStyle = '#00cc44';
    ctx.shadowColor = '#00ff66';
    ctx.shadowBlur = 4;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.blocks[r][c]) {
          ctx.fillRect(this.x + c * this.bs, this.y + r * this.bs, this.bs - 1, this.bs - 1);
        }
      }
    }
    ctx.shadowBlur = 0;
  }
}

class Game {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.state = STATE.MENU;
    this.score = 0;
    this.highScore = 0;
    this.keys = {};
    this.prevKeys = {};
    this.benjiImage = null;

    this._loadImage();
    this._bindInput();
    this._loop();
  }

  _loadImage() {
    const img = new Image();
    img.onload = () => { this.benjiImage = img; };
    img.onerror = () => { this.benjiImage = null; };
    img.src = 'Benji-transparent.png';
  }

  _bindInput() {
    window.addEventListener('keydown', e => {
      this.keys[e.key] = true;
      // Prevent page scroll on arrows/space
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => { this.keys[e.key] = false; });
  }

  _startGame() {
    this.score = 0;
    this.player = new Player();
    this.formation = new EnemyFormation(this.benjiImage);
    // 4 shields evenly spaced; each is 72px wide (12 cols × 6px)
    const shieldW = 12 * 6;
    const gap = (CANVAS_W - 4 * shieldW) / 5;
    const shieldY = CANVAS_H - 140;
    this.shields = [0, 1, 2, 3].map(i => new Shield(gap + i * (shieldW + gap), shieldY));
    this.state = STATE.PLAYING;
  }

  _checkCollisions() {
    const playerBullets = this.player.bullets;
    const enemyBullets = this.formation.bullets;
    const alive = this.formation.getAliveEnemies();

    // Player bullets vs enemies
    playerBullets.forEach(b => {
      if (!b.alive) return;
      alive.forEach(e => {
        if (!e.alive) return;
        if (b.x >= e.x && b.x <= e.x + ENEMY_W &&
            b.y >= e.y && b.y <= e.y + ENEMY_H) {
          b.alive = false;
          e.alive = false;
          e.hitFlash = 8;
          this.score += e.points;
        }
      });
    });

    // Bullets vs shields
    [...playerBullets, ...enemyBullets].forEach(b => {
      if (!b.alive) return;
      this.shields.forEach(s => {
        if (s.hitTest(b.x, b.y) || s.hitTest(b.x, b.y + b.h)) {
          b.alive = false;
        }
      });
    });

    // Enemy bullets vs player
    enemyBullets.forEach(b => {
      if (!b.alive) return;
      const p = this.player;
      if (b.x >= p.x && b.x <= p.x + p.w &&
          b.y >= p.y && b.y <= p.y + p.h) {
        b.alive = false;
        if (p.hit()) {
          if (p.lives <= 0) {
            this.state = STATE.GAME_OVER;
            if (this.score > this.highScore) this.highScore = this.score;
          }
        }
      }
    });

    // Check if enemies reached the bottom
    const reachedBottom = alive.some(e => e.y + ENEMY_H >= this.player.y);
    if (reachedBottom) {
      this.state = STATE.GAME_OVER;
      if (this.score > this.highScore) this.highScore = this.score;
    }

    // Check win
    if (this.formation.aliveCount === 0) {
      this.state = STATE.WIN;
      if (this.score > this.highScore) this.highScore = this.score;
    }
  }

  _drawHUD() {
    const ctx = this.ctx;

    // Score
    ctx.fillStyle = '#00ff88';
    ctx.font = 'bold 20px Courier New';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE: ' + this.score, 10, 30);

    // High score
    ctx.fillStyle = '#ffff00';
    ctx.textAlign = 'center';
    ctx.fillText('BEST: ' + this.highScore, CANVAS_W / 2, 30);

    // Lives
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff4444';
    ctx.font = 'bold 20px Courier New';
    for (let i = 0; i < this.player.lives; i++) {
      this._drawHeart(ctx, CANVAS_W - 30 - i * 34, 18);
    }

    // Lost lives (grey)
    for (let i = this.player.lives; i < 3; i++) {
      ctx.globalAlpha = 0.25;
      this._drawHeart(ctx, CANVAS_W - 30 - i * 34, 18);
      ctx.globalAlpha = 1;
    }
  }

  _drawHeart(ctx, x, y) {
    ctx.save();
    ctx.fillStyle = '#ff4444';
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 6;
    ctx.font = '22px serif';
    ctx.textAlign = 'center';
    ctx.fillText('♥', x, y + 8);
    ctx.restore();
  }

  _drawMenu() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    this._drawStars();

    // Title
    ctx.save();
    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#00ff88';
    ctx.font = 'bold 64px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('BENJI', CANVAS_W / 2, 160);
    ctx.font = 'bold 40px Courier New';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('INVADERS', CANVAS_W / 2, 215);
    ctx.restore();

    // Draw Benji in center if loaded
    if (this.benjiImage) {
      const imgSize = 120;
      ctx.save();
      ctx.shadowColor = '#00ff88';
      ctx.shadowBlur = 20;
      ctx.drawImage(this.benjiImage, CANVAS_W / 2 - imgSize / 2, 250, imgSize, imgSize);
      ctx.restore();
    }

    // Instructions
    const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 400);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffff00';
    ctx.font = 'bold 24px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('לחץ SPACE להתחלה', CANVAS_W / 2, 410);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#aaaaaa';
    ctx.font = '16px Courier New';
    ctx.fillText('חצים ← → להזזה  |  SPACE לירי', CANVAS_W / 2, 480);

    if (this.highScore > 0) {
      ctx.fillStyle = '#ffff00';
      ctx.font = '18px Courier New';
      ctx.fillText('שיא: ' + this.highScore, CANVAS_W / 2, 520);
    }
  }

  _drawGameOver() {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.shadowColor = '#ff4444';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#ff4444';
    ctx.font = 'bold 72px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', CANVAS_W / 2, 250);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Courier New';
    ctx.fillText('ניקוד: ' + this.score, CANVAS_W / 2, 320);

    if (this.score >= this.highScore && this.score > 0) {
      ctx.fillStyle = '#ffff00';
      ctx.font = '24px Courier New';
      ctx.fillText('שיא חדש! 🎉', CANVAS_W / 2, 365);
    }

    const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 400);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#00ff88';
    ctx.font = 'bold 24px Courier New';
    ctx.fillText('לחץ SPACE לניסיון נוסף', CANVAS_W / 2, 430);
    ctx.restore();
  }

  _drawWin() {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.shadowColor = '#00ff88';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#00ff88';
    ctx.font = 'bold 60px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('ניצחת! 🐶', CANVAS_W / 2, 230);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Courier New';
    ctx.fillText('ניקוד: ' + this.score, CANVAS_W / 2, 300);

    if (this.benjiImage) {
      ctx.drawImage(this.benjiImage, CANVAS_W / 2 - 50, 330, 100, 100);
    }

    const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 400);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffff00';
    ctx.font = 'bold 24px Courier New';
    ctx.fillText('לחץ SPACE לשחק שוב', CANVAS_W / 2, 470);
    ctx.restore();
  }

  _drawStars() {
    if (!this._stars) {
      this._stars = Array.from({ length: 80 }, () => ({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        r: Math.random() * 1.5 + 0.3,
        alpha: Math.random()
      }));
    }
    const ctx = this.ctx;
    this._stars.forEach(s => {
      s.alpha += (Math.random() - 0.5) * 0.05;
      s.alpha = Math.max(0.1, Math.min(1, s.alpha));
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  _isKeyJustPressed(key) {
    return this.keys[key] && !this.prevKeys[key];
  }

  _loop() {
    const ctx = this.ctx;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (this.state === STATE.MENU) {
      this._drawMenu();
      if (this._isKeyJustPressed(' ')) {
        this._startGame();
      }
    } else if (this.state === STATE.PLAYING) {
      this._drawStars();
      this.player.update(this.keys);
      this.formation.update();
      this._checkCollisions();
      this.formation.draw(ctx);
      this.shields.forEach(s => s.draw(ctx));
      this.player.draw(ctx);
      this._drawHUD();
    } else if (this.state === STATE.GAME_OVER) {
      this._drawStars();
      this.formation.draw(ctx);
      this.shields.forEach(s => s.draw(ctx));
      this.player.draw(ctx);
      this._drawHUD();
      this._drawGameOver();
      if (this._isKeyJustPressed(' ')) {
        this._startGame();
      }
    } else if (this.state === STATE.WIN) {
      this._drawStars();
      this._drawHUD();
      this._drawWin();
      if (this._isKeyJustPressed(' ')) {
        this._startGame();
      }
    }

    // Save previous keys state for edge detection
    this.prevKeys = { ...this.keys };

    requestAnimationFrame(() => this._loop());
  }
}

// Start the game
window.addEventListener('load', () => {
  new Game();
});
