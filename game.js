// 游戏类
class Game {
    constructor() {
        // 游戏配置
        this.config = {
            canvasWidth: window.innerWidth,
            canvasHeight: window.innerHeight - 60, // 减去状态栏高度
            drillSize: 30, // 钻头大小
            drillSpeed: 5, // 钻头移动速度
            monsterSpeed: 2, // 怪物基础移动速度
            oreFallSpeed: 3, // 矿石掉落速度
            expThreshold: 30, // 升级所需经验值（降低）
            initialShield: 5, // 初始护盾值
            initialHealth: 5, // 初始生命值
            layerDepths: {
                soil: 0, // 土层深度
                copper: 500, // 铜矿层深度
                crystal: 1500, // 水晶层深度
                lava: 3000 // 熔岩层深度
            }
        };

        // 游戏状态
        this.gameState = {
            isPlaying: false, // 游戏是否正在进行
            depth: 0, // 钻探深度
            score: 0, // 游戏分数
            shield: this.config.initialShield, // 护盾值
            maxShield: this.config.initialShield, // 护盾最大值
            health: this.config.initialHealth, // 生命值
            maxHealth: this.config.initialHealth, // 生命值最大值
            exp: 0, // 经验值
            level: 1, // 等级
            highScore: this.getStoredValue('highScore', 0), // 最高分
            deepestRecord: this.getStoredValue('deepestRecord', 0) // 最深记录
        };

        // 护盾技能状态
        this.shieldSkill = {
            isActive: false, // 护盾是否激活
            cooldown: 0, // 冷却时间
            maxCooldown: 10, // 最大冷却时间（秒）
            duration: 5, // 护盾持续时间（秒）
            lastActivation: 0 // 上次激活时间
        };

        // 游戏元素
        this.drill = {
            x: this.config.canvasWidth / 2,
            y: this.config.canvasHeight / 2,
            width: this.config.drillSize,
            height: this.config.drillSize,
            speed: this.config.drillSpeed
        };

        // 控制状态
        this.controls = {
            up: false,
            down: false,
            left: false,
            right: false,
            touchStartX: 0,
            touchStartY: 0
        };

        // 游戏对象
        this.monsters = [];
        this.ores = [];
        this.projectiles = [];
        this.particles = [];
        this.effects = [];
        this.powerUps = [];
        
        // 道具状态
        this.isInvincible = false;
        this.isDoubleExp = false;
        this.timeScale = 1;
        this.hasOreMagnet = false;

        // 对象池
        this.objectPools = {
            projectiles: [], // 弹幕对象池
            particles: [], // 粒子对象池
            effects: [] // 特效对象池
        };

        // 技能系统
        this.skills = {
            miningBlast: [
                { name: '爆破范围', desc: '挖矿范围 +15%', effect: 'miningRange' },
                { name: '爆破伤害', desc: '挖矿伤害 +20%', effect: 'miningDamage' },
                { name: '爆破速度', desc: '挖矿速度 +20%', effect: 'miningSpeed' },
                { name: '经验加成', desc: '矿石经验 +20%', effect: 'expBonus' },
                { name: '爆破精通', desc: '所有爆破技能效果 +10%', effect: 'blastMastery' }
            ],
            projectileCombat: [
                { name: '弹幕数量', desc: '弹幕数量 +1', effect: 'projectileCount' },
                { name: '弹幕速度', desc: '弹幕速度 +15%', effect: 'projectileSpeed' },
                { name: '弹幕伤害', desc: '弹幕伤害 +20%', effect: 'projectileDamage' },
                { name: '弹幕穿透', desc: '弹幕可以穿透2个目标', effect: 'projectilePierce' }
            ],
            shieldSurvival: [
                { name: '护盾恢复', desc: '每15秒恢复1点护盾', effect: 'shieldRegen' },
                { name: '生命强化', desc: '生命值最大值 +1', effect: 'healthMax' },
                { name: '护盾强化', desc: '护盾最大值 +1', effect: 'shieldMax' },
                { name: '护盾延长', desc: '主动护盾持续时间 +1秒', effect: 'shieldDuration' },
                { name: '冷却缩减', desc: '主动护盾冷却 -1秒', effect: 'shieldCooldown' },
                { name: '伤害减免', desc: '受到的伤害 -15%', effect: 'damageReduction' },
                { name: '生存专家', desc: '所有生存技能效果 +10%', effect: 'survivalMastery' }
            ]
        };

        // 已解锁的技能
        this.unlockedSkills = [];

        // 游戏画布和上下文
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');

        // 时间戳
        this.lastTime = 0;
        this.deltaTime = 0;
    }

    // 获取存储的值
    getStoredValue(key, defaultValue) {
        try {
            const value = localStorage.getItem(key);
            return value ? parseInt(value) : defaultValue;
        } catch (e) {
            return defaultValue;
        }
    }

    // 存储值
    setStoredValue(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (e) {
            console.warn('localStorage not available:', e);
        }
    }

    // 从对象池获取对象
    /**
     * 从对象池获取对象，如果没有则创建新对象
     * @param {string} type - 对象类型
     * @param {Object} properties - 对象属性
     * @returns {Object} - 对象
     */
    getFromPool(type, properties) {
        const pool = this.objectPools[type];
        if (pool && pool.length > 0) {
            const obj = pool.pop();
            // 重置对象属性
            Object.assign(obj, properties);
            return obj;
        }
        // 创建新对象
        return properties;
    }

    // 回收对象到对象池
    /**
     * 回收对象到对象池
     * @param {string} type - 对象类型
     * @param {Object} obj - 要回收的对象
     */
    recycleToPool(type, obj) {
        const pool = this.objectPools[type];
        if (pool) {
            // 清空对象属性
            Object.keys(obj).forEach(key => {
                if (typeof obj[key] === 'number') {
                    obj[key] = 0;
                } else if (typeof obj[key] === 'boolean') {
                    obj[key] = false;
                } else if (typeof obj[key] === 'string') {
                    obj[key] = '';
                } else if (Array.isArray(obj[key])) {
                    obj[key] = [];
                } else if (typeof obj[key] === 'object' && obj[key] !== null) {
                    obj[key] = {};
                }
            });
            pool.push(obj);
        }
    }

    // 设置画布尺寸
    resizeCanvas() {
        this.config.canvasWidth = window.innerWidth;
        this.config.canvasHeight = window.innerHeight - 60;
        this.canvas.width = this.config.canvasWidth;
        this.canvas.height = this.config.canvasHeight;
        this.drill.x = this.config.canvasWidth / 2;
        this.drill.y = this.config.canvasHeight / 2;
    }

    // 初始化游戏
    initGame() {
        this.initCanvas();
        this.bindEventListeners();
        this.startGame();
        this.startGameLoop();
    }

    // 初始化画布
    initCanvas() {
        this.resizeCanvas();
    }

    // 绑定事件监听器
    bindEventListeners() {
        window.addEventListener('resize', () => this.resizeCanvas());
        this.setupControls();
        this.setupMenuControls();
        this.setupPauseControls();
    }

    // 设置暂停控制
    setupPauseControls() {
        // 暂停按钮
        const pauseBtn = document.getElementById('pause-btn');
        if (pauseBtn) {
            pauseBtn.addEventListener('click', () => this.pauseGame());
        }

        // 继续游戏按钮
        const resumeBtn = document.getElementById('resume-btn');
        if (resumeBtn) {
            resumeBtn.addEventListener('click', () => this.resumeGame());
        }

        // 重新开始按钮
        const restartGameBtn = document.getElementById('restart-game-btn');
        if (restartGameBtn) {
            restartGameBtn.addEventListener('click', () => {
                this.resumeGame();
                this.startGame();
            });
        }

        // 返回主菜单按钮
        const pauseBackToMenuBtn = document.getElementById('pause-back-to-menu-btn');
        if (pauseBackToMenuBtn) {
            pauseBackToMenuBtn.addEventListener('click', () => {
                this.resumeGame();
                this.showMainMenu();
            });
        }

        // ESC键暂停和空格键激活护盾
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.gameState.isPlaying) {
                this.pauseGame();
            }
            if (e.key === ' ' && this.gameState.isPlaying) {
                e.preventDefault(); // 防止页面滚动
                this.activateShieldSkill();
            }
        });
    }

    // 暂停游戏
    pauseGame() {
        this.gameState.isPlaying = false;
        document.getElementById('pause-panel').style.display = 'block';
    }

    // 继续游戏
    resumeGame() {
        this.gameState.isPlaying = true;
        document.getElementById('pause-panel').style.display = 'none';
    }

    // 激活护盾技能
    activateShieldSkill() {
        const now = Date.now();
        
        // 检查是否有足够的护盾
        if (this.gameState.shield < 1) {
            return; // 护盾不足，无法激活
        }
        
        // 计算技能加成后的冷却时间
        let cooldown = 10;
        let duration = 5;
        
        // 应用技能加成
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'shieldCooldown') {
                cooldown -= 2;
            }
            if (skill.effect === 'shieldDuration') {
                duration += 2;
            }
            if (skill.effect === 'survivalMastery') {
                cooldown *= 0.85;
                duration *= 1.15;
            }
        }
        
        // 检查是否在冷却中
        if (now - this.shieldSkill.lastActivation < cooldown * 1000) {
            return; // 还在冷却中，无法激活
        }
        
        // 消耗1点护盾
        this.gameState.shield -= 1;
        
        // 更新护盾技能状态
        this.shieldSkill.maxCooldown = cooldown;
        this.shieldSkill.duration = duration;
        
        // 激活护盾
        this.shieldSkill.isActive = true;
        this.shieldSkill.lastActivation = now;
        this.playSound('powerUp');
        // 添加护盾激活特效
        this.createFlash(this.drill.x + this.drill.width / 2, this.drill.y + this.drill.height / 2);
        
        // 更新UI
        this.updateUI();
    }

    // 更新护盾技能状态
    updateShieldSkill(timestamp) {
        const now = Date.now();
        
        // 计算技能加成后的冷却时间和持续时间
        let cooldown = 10;
        let duration = 5;
        
        // 应用技能加成
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'shieldCooldown') {
                cooldown -= 2;
            }
            if (skill.effect === 'shieldDuration') {
                duration += 2;
            }
            if (skill.effect === 'survivalMastery') {
                cooldown *= 0.85;
                duration *= 1.15;
            }
        }
        
        // 检查护盾是否应该结束
        if (this.shieldSkill.isActive) {
            if (now - this.shieldSkill.lastActivation > duration * 1000) {
                this.shieldSkill.isActive = false;
            }
        }
        // 计算冷却时间
        const timeSinceLastActivation = now - this.shieldSkill.lastActivation;
        this.shieldSkill.cooldown = Math.max(0, cooldown - timeSinceLastActivation / 1000);
    }

    // 设置菜单控制
    setupMenuControls() {
        // 开始游戏按钮
        const startBtn = document.getElementById('start-btn');
        if (startBtn) {
            startBtn.addEventListener('click', () => this.startGame());
        }

        // 升级实验室按钮
        const labBtn = document.getElementById('lab-btn');
        if (labBtn) {
            labBtn.addEventListener('click', () => this.showLabPanel());
        }

        // 钻头仓库按钮
        const skinBtn = document.getElementById('skin-btn');
        if (skinBtn) {
            skinBtn.addEventListener('click', () => this.showSkinPanel());
        }

        // 设置按钮
        const settingsBtn = document.getElementById('settings-btn');
        if (settingsBtn) {
            settingsBtn.addEventListener('click', () => this.showSettingsPanel());
        }

        // 返回主菜单按钮
        const backToMenuBtn = document.getElementById('back-to-menu-btn');
        if (backToMenuBtn) {
            backToMenuBtn.addEventListener('click', () => this.showMainMenu());
        }

        // 关闭实验室面板按钮
        const closeLabBtn = document.getElementById('close-lab-btn');
        if (closeLabBtn) {
            closeLabBtn.addEventListener('click', () => this.hideLabPanel());
        }

        // 关闭皮肤面板按钮
        const closeSkinBtn = document.getElementById('close-skin-btn');
        if (closeSkinBtn) {
            closeSkinBtn.addEventListener('click', () => this.hideSkinPanel());
        }
    }

    // 显示主菜单
    showMainMenu() {
        document.getElementById('main-menu').style.display = 'block';
        document.getElementById('game-container').style.display = 'none';
        document.getElementById('lab-panel').style.display = 'none';
        document.getElementById('skin-panel').style.display = 'none';
    }

    // 显示游戏容器
    showGameContainer() {
        document.getElementById('main-menu').style.display = 'none';
        document.getElementById('game-container').style.display = 'block';
    }

    // 显示实验室面板
    showLabPanel() {
        document.getElementById('main-menu').style.display = 'none';
        document.getElementById('lab-panel').style.display = 'block';
    }

    // 隐藏实验室面板
    hideLabPanel() {
        document.getElementById('lab-panel').style.display = 'none';
        document.getElementById('main-menu').style.display = 'block';
    }

    // 显示皮肤面板
    showSkinPanel() {
        document.getElementById('main-menu').style.display = 'none';
        document.getElementById('skin-panel').style.display = 'block';
    }

    // 隐藏皮肤面板
    hideSkinPanel() {
        document.getElementById('skin-panel').style.display = 'none';
        document.getElementById('main-menu').style.display = 'block';
    }

    // 显示设置面板
    showSettingsPanel() {
        // 这里可以添加设置面板的显示逻辑
        alert('设置功能即将推出，敬请期待！');
    }

    // 启动游戏循环
    startGameLoop() {
        requestAnimationFrame((timestamp) => this.gameLoop(timestamp));
    }

    // 设置控制
    setupControls() {
        // 键盘控制
        window.addEventListener('keydown', (e) => {
            switch(e.key) {
                case 'w':
                case 'ArrowUp':
                    this.controls.up = true;
                    break;
                case 's':
                case 'ArrowDown':
                    this.controls.down = true;
                    break;
                case 'a':
                case 'ArrowLeft':
                    this.controls.left = true;
                    break;
                case 'd':
                case 'ArrowRight':
                    this.controls.right = true;
                    break;
            }
        });

        window.addEventListener('keyup', (e) => {
            switch(e.key) {
                case 'w':
                case 'ArrowUp':
                    this.controls.up = false;
                    break;
                case 's':
                case 'ArrowDown':
                    this.controls.down = false;
                    break;
                case 'a':
                case 'ArrowLeft':
                    this.controls.left = false;
                    break;
                case 'd':
                case 'ArrowRight':
                    this.controls.right = false;
                    break;
            }
        });

        // 触屏控制
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.controls.touchStartX = e.touches[0].clientX;
            this.controls.touchStartY = e.touches[0].clientY;
        });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            let touchX = e.touches[0].clientX;
            let touchY = e.touches[0].clientY;
            let deltaX = touchX - this.controls.touchStartX;
            let deltaY = touchY - this.controls.touchStartY;

            // 重置控制状态
            this.controls.up = false;
            this.controls.down = false;
            this.controls.left = false;
            this.controls.right = false;

            // 根据滑动方向设置控制
            if (Math.abs(deltaY) > Math.abs(deltaX)) {
                if (deltaY < -10) this.controls.up = true;
                if (deltaY > 10) this.controls.down = true;
            } else {
                if (deltaX < -10) this.controls.left = true;
                if (deltaX > 10) this.controls.right = true;
            }
        });

        // 触屏结束事件
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            // 重置控制状态
            this.controls.up = false;
            this.controls.down = false;
            this.controls.left = false;
            this.controls.right = false;
        });

        // 重启按钮
        document.getElementById('restart-btn').addEventListener('click', () => this.startGame());
    }

    // 开始游戏
    startGame() {
        // 显示游戏容器
        this.showGameContainer();

        // 重置游戏状态
        this.gameState = {
            isPlaying: true,
            depth: 0,
            score: 0,
            shield: this.config.initialShield,
            maxShield: this.config.initialShield,
            health: this.config.initialHealth,
            maxHealth: this.config.initialHealth,
            exp: 0,
            level: 1,
            highScore: this.getStoredValue('highScore', 0),
            deepestRecord: this.getStoredValue('deepestRecord', 0)
        };

        // 重置护盾技能状态
        this.shieldSkill = {
            isActive: false,
            cooldown: 0,
            maxCooldown: 10,
            duration: 5,
            lastActivation: 0
        };

        // 重置游戏对象
        this.drill = {
            x: this.config.canvasWidth / 2,
            y: this.config.canvasHeight / 2,
            width: this.config.drillSize,
            height: this.config.drillSize,
            speed: this.config.drillSpeed
        };

        this.monsters = [];
        this.ores = [];
        this.projectiles = [];
        this.particles = [];
        this.effects = [];
        this.unlockedSkills = [];
        this.powerUps = [];

        // 重置道具状态
        this.isInvincible = false;
        this.isDoubleExp = false;
        this.timeScale = 1;
        this.hasOreMagnet = false;

        // 隐藏游戏结束面板
        document.getElementById('game-over-panel').style.display = 'none';
        document.getElementById('level-up-panel').style.display = 'none';

        // 更新UI
        this.updateUI();
    }

    // 更新UI
    updateUI() {
        // 检查DOM元素是否存在
        const depthElement = document.getElementById('depth');
        const scoreElement = document.getElementById('score');
        const shieldElement = document.getElementById('shield');
        const healthElement = document.getElementById('health');
        const shieldSkillStatusElement = document.getElementById('shield-skill-status');
        const expFillElement = document.getElementById('exp-fill');
        const levelElement = document.getElementById('level');
        const fragmentsElement = document.getElementById('fragments');
        
        if (depthElement) depthElement.textContent = `${Math.floor(this.gameState.depth)}m`;
        if (scoreElement) scoreElement.textContent = this.gameState.score;
        if (shieldElement) shieldElement.textContent = this.gameState.shield;
        if (healthElement) healthElement.textContent = this.gameState.health;
        if (shieldSkillStatusElement) {
            if (this.shieldSkill.isActive) {
                shieldSkillStatusElement.textContent = `护盾激活中!`;
                shieldSkillStatusElement.style.color = '#51cf66';
            } else if (this.shieldSkill.cooldown > 0) {
                shieldSkillStatusElement.textContent = `冷却中 ${Math.ceil(this.shieldSkill.cooldown)}s`;
                shieldSkillStatusElement.style.color = '#999';
            } else {
                shieldSkillStatusElement.textContent = `空格键激活`;
                shieldSkillStatusElement.style.color = '#ffd93d';
            }
        }
        
        // 更新护盾冷却进度条
        const shieldCooldownFillElement = document.getElementById('shield-cooldown-fill');
        if (shieldCooldownFillElement) {
            if (this.shieldSkill.cooldown > 0) {
                // 计算技能加成后的冷却时间
                let cooldown = 10;
                for (let skill of this.unlockedSkills) {
                    if (skill.effect === 'shieldCooldown') {
                        cooldown -= 2;
                    }
                    if (skill.effect === 'survivalMastery') {
                        cooldown *= 0.85;
                    }
                }
                const progress = (1 - this.shieldSkill.cooldown / cooldown) * 100;
                shieldCooldownFillElement.style.width = `${Math.max(0, Math.min(100, progress))}%`;
            } else {
                shieldCooldownFillElement.style.width = '100%';
            }
        }
        if (expFillElement) expFillElement.style.width = `${(this.gameState.exp / this.config.expThreshold) * 100}%`;
        if (levelElement) levelElement.textContent = this.gameState.level;
        if (fragmentsElement) fragmentsElement.textContent = this.getOreFragments();
    }

    // 生成矿石
    generateOres() {
        if (Math.random() < 0.02) {
            let oreType = this.getOreTypeByDepth(this.gameState.depth);
            // 深度越深，稀有矿石概率越高
            let rand = Math.random();
            let depthFactor = Math.min(this.gameState.depth / 1000, 1);
            
            if (rand < depthFactor * 0.3 && this.gameState.depth >= this.config.layerDepths.copper) {
                oreType = 'copper';
            } else if (rand < depthFactor * 0.2 && this.gameState.depth >= this.config.layerDepths.crystal) {
                oreType = 'crystal';
            } else if (rand < depthFactor * 0.1 && this.gameState.depth >= this.config.layerDepths.lava) {
                oreType = 'lava';
            }
            
            this.ores.push({
                x: Math.random() * (this.config.canvasWidth - 20),
                y: -30,
                width: 20,
                height: 20,
                type: oreType,
                value: this.getOreValue(oreType),
                exp: this.getOreExp(oreType)
            });
        }
        
        // 随机生成道具
        this.generatePowerUps();
    }

    // 生成道具
    generatePowerUps() {
        if (Math.random() < 0.005) { // 0.5% 的概率生成道具
            const powerUpTypes = [
                { type: 'invincible', name: '无敌护盾', duration: 5000 },
                { type: 'clearMonsters', name: '全屏清怪', duration: 0 },
                { type: 'doubleExp', name: '双倍经验', duration: 10000 },
                { type: 'slowTime', name: '慢动作', duration: 8000 },
                { type: 'oreMagnet', name: '矿石吸附', duration: 15000 }
            ];
            
            const randomPowerUp = powerUpTypes[Math.floor(Math.random() * powerUpTypes.length)];
            
            this.powerUps.push({
                x: Math.random() * (this.config.canvasWidth - 25),
                y: -30,
                width: 25,
                height: 25,
                type: randomPowerUp.type,
                name: randomPowerUp.name,
                duration: randomPowerUp.duration,
                collected: false
            });
        }
    }

    // 更新道具
    updatePowerUps() {
        const toRemove = [];
        
        for (let i = 0; i < this.powerUps.length; i++) {
            let powerUp = this.powerUps[i];
            powerUp.y += this.config.oreFallSpeed;
            
            // 检查是否与钻头碰撞
            if (this.checkCollision(this.drill, powerUp)) {
                this.collectPowerUp(powerUp);
                toRemove.push(i);
            } else if (powerUp.y > this.config.canvasHeight) {
                toRemove.push(i);
            }
        }
        
        // 批量删除
        for (let i = toRemove.length - 1; i >= 0; i--) {
            this.powerUps.splice(toRemove[i], 1);
        }
    }

    // 收集道具
    collectPowerUp(powerUp) {
        // 触发道具效果
        switch(powerUp.type) {
            case 'invincible':
                this.activateInvincible(powerUp.duration);
                break;
            case 'clearMonsters':
                this.clearAllMonsters();
                break;
            case 'doubleExp':
                this.activateDoubleExp(powerUp.duration);
                break;
            case 'slowTime':
                this.activateSlowTime(powerUp.duration);
                break;
            case 'oreMagnet':
                this.activateOreMagnet(powerUp.duration);
                break;
        }
        
        // 显示道具收集反馈
        this.showPowerUpFeedback(powerUp.x + powerUp.width / 2, powerUp.y + powerUp.height / 2, powerUp.name);
    }

    // 激活无敌护盾
    activateInvincible(duration) {
        this.isInvincible = true;
        setTimeout(() => {
            this.isInvincible = false;
        }, duration);
    }

    // 清除所有怪物
    clearAllMonsters() {
        for (let monster of this.monsters) {
            // 生成爆炸效果
            this.createExplosion(monster.x + monster.width / 2, monster.y + monster.height / 2, 20, '#ff6b6b');
        }
        this.monsters = [];
    }

    // 激活双倍经验
    activateDoubleExp(duration) {
        this.isDoubleExp = true;
        setTimeout(() => {
            this.isDoubleExp = false;
        }, duration);
    }

    // 激活慢动作
    activateSlowTime(duration) {
        this.timeScale = 0.5;
        setTimeout(() => {
            this.timeScale = 1;
        }, duration);
    }

    // 激活矿石吸附
    activateOreMagnet(duration) {
        this.hasOreMagnet = true;
        setTimeout(() => {
            this.hasOreMagnet = false;
        }, duration);
    }

    // 显示道具收集反馈
    showPowerUpFeedback(x, y, name) {
        this.createFloatingText(x, y, `获得: ${name}`, '#51cf66');
        this.playSound('powerUp');
        this.createExplosion(x, y, 15, '#51cf66');
    }

    // 绘制道具
    drawPowerUps() {
        for (let powerUp of this.powerUps) {
            // 绘制道具背景
            this.ctx.shadowColor = '#51cf66';
            this.ctx.shadowBlur = 10;
            this.ctx.fillStyle = '#51cf66';
            this.drawRoundedRect(powerUp.x, powerUp.y, powerUp.width, powerUp.height, 5);
            this.ctx.shadowBlur = 0;
            
            // 绘制道具图标
            this.ctx.fillStyle = '#fff';
            this.ctx.font = '12px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            
            let icon = '?';
            switch(powerUp.type) {
                case 'invincible': icon = '🛡️'; break;
                case 'clearMonsters': icon = '💣'; break;
                case 'doubleExp': icon = '⭐'; break;
                case 'slowTime': icon = '⏱️'; break;
                case 'oreMagnet': icon = '🧲'; break;
            }
            
            this.ctx.fillText(icon, powerUp.x + powerUp.width / 2, powerUp.y + powerUp.height / 2);
        }
    }

    // 根据深度获取矿石类型
    getOreTypeByDepth(depth) {
        if (depth >= this.config.layerDepths.lava) return 'lava';
        if (depth >= this.config.layerDepths.crystal) return 'crystal';
        if (depth >= this.config.layerDepths.copper) return 'copper';
        return 'soil';
    }

    // 获取矿石价值
    getOreValue(type) {
        switch(type) {
            case 'soil': return 1;
            case 'copper': return 5;
            case 'crystal': return 15;
            case 'lava': return 30;
            default: return 1;
        }
    }

    // 获取矿石经验
    getOreExp(type) {
        switch(type) {
            case 'soil': return 10;
            case 'copper': return 25;
            case 'crystal': return 45;
            case 'lava': return 70;
            default: return 10;
        }
    }

    // 生成怪物
    generateMonsters() {
        // 难度随深度增加
        const depth = this.gameState.depth;
        const difficulty = 1 + (depth / 100) * 0.1;
        
        // 怪物生成概率随深度增加
        const spawnRate = Math.min(0.01 * difficulty, 0.05);
        
        if (Math.random() < spawnRate) {
            let monsterType = this.getMonsterTypeByDepth(depth);
            let monster = {
                x: Math.random() * (this.config.canvasWidth - 30),
                y: -40,
                width: 30,
                height: 30,
                type: monsterType,
                speed: this.getMonsterSpeed(monsterType, depth),
                health: this.getMonsterHealth(monsterType, depth),
                maxHealth: this.getMonsterHealth(monsterType, depth),
                damage: 1,
                hasHealthBar: depth > 1000, // 深度超过1000m的怪物显示生命条
                canShoot: depth > 1500, // 深度超过1500m的怪物可以发射弹幕
                shootCooldown: 0,
                shootInterval: 3000
            };
            
            // 深度超过2000m，生成精英怪物
            if (depth > 2000 && Math.random() < 0.3) {
                monster.type = 'elite';
                monster.width = 40;
                monster.height = 40;
                monster.health *= 2;
                monster.maxHealth *= 2;
                monster.speed *= 1.5;
                monster.damage = 2;
                monster.hasHealthBar = true;
                monster.canShoot = true;
                monster.shootInterval = 2000;
            }
            
            this.monsters.push(monster);
        }
    }

    // 根据深度获取怪物类型
    getMonsterTypeByDepth(depth) {
        if (depth >= this.config.layerDepths.lava) return 'lava';
        if (depth >= this.config.layerDepths.crystal) return 'crystal';
        if (depth >= this.config.layerDepths.copper) return 'copper';
        return 'soil';
    }

    // 获取怪物速度
    getMonsterSpeed(type, depth) {
        // 基础速度
        let baseSpeed;
        switch(type) {
            case 'soil': baseSpeed = 1.5;
                break;
            case 'copper': baseSpeed = 2;
                break;
            case 'crystal': baseSpeed = 2.5;
                break;
            case 'lava': baseSpeed = 3;
                break;
            default: baseSpeed = 1.5;
        }
        
        // 随深度增加速度
        const speedMultiplier = 1 + (depth / 100) * 0.05;
        return baseSpeed * speedMultiplier;
    }

    // 获取怪物生命值
    getMonsterHealth(type, depth) {
        // 基础血量
        let baseHealth;
        switch(type) {
            case 'soil': baseHealth = 1;
                break;
            case 'copper': baseHealth = 2;
                break;
            case 'crystal': baseHealth = 3;
                break;
            case 'lava': baseHealth = 4;
                break;
            default: baseHealth = 1;
        }
        
        // 随深度增加血量
        const healthMultiplier = 1 + (depth / 100) * 0.1;
        return Math.floor(baseHealth * healthMultiplier);
    }

    // 更新钻头位置
    updateDrill() {
        // 应用挖矿速度技能
        let speed = this.drill.speed;
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'miningSpeed') {
                speed *= 1.25; // 挖矿速度 +25%
            }
            if (skill.effect === 'blastMastery') {
                speed *= 1.15; // 所有爆破技能效果 +15%
            }
        }

        // 应用控制
        if (this.controls.up) this.drill.y -= speed;
        if (this.controls.down) this.drill.y += speed;
        if (this.controls.left) this.drill.x -= speed;
        if (this.controls.right) this.drill.x += speed;

        // 边界检查，添加容错
        const minX = 0;
        const maxX = Math.max(0, this.config.canvasWidth - this.drill.width);
        const minY = 0;
        const maxY = Math.max(0, this.config.canvasHeight - this.drill.height);
        
        this.drill.x = Math.max(minX, Math.min(this.drill.x, maxX));
        this.drill.y = Math.max(minY, Math.min(this.drill.y, maxY));
    }

    // 更新矿石
    updateOres() {
        // 标记需要删除的矿石
        const toRemove = [];
        
        // 应用挖矿范围技能
        let miningRange = 1;
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'miningRange') {
                miningRange *= 1.2; // 挖矿范围 +20%
            }
            if (skill.effect === 'blastMastery') {
                miningRange *= 1.15; // 所有爆破技能效果 +15%
            }
        }

        for (let i = 0; i < this.ores.length; i++) {
            let ore = this.ores[i];
            ore.y += this.config.oreFallSpeed;

            // 检查是否与钻头碰撞（考虑挖矿范围）
            const drillWithRange = {
                x: this.drill.x - (this.drill.width * (miningRange - 1) / 2),
                y: this.drill.y - (this.drill.height * (miningRange - 1) / 2),
                width: this.drill.width * miningRange,
                height: this.drill.height * miningRange
            };

            if (this.checkCollision(drillWithRange, ore)) {
                // 挖矿
                this.mineOre(ore);
                toRemove.push(i);
            } else if (ore.y > this.config.canvasHeight) {
                // 移除超出屏幕的矿石
                toRemove.push(i);
            }
        }

        // 批量删除（从后往前删除，避免索引偏移）
        for (let i = toRemove.length - 1; i >= 0; i--) {
            this.ores.splice(toRemove[i], 1);
        }
    }

    // 更新怪物
    updateMonsters() {
        // 标记需要删除的怪物
        const toRemove = [];
        const now = Date.now();
        
        for (let i = 0; i < this.monsters.length; i++) {
            let monster = this.monsters[i];
            monster.y += monster.speed;

            // 怪物攻击逻辑
            if (monster.canShoot) {
                monster.shootCooldown -= this.deltaTime * 1000;
                if (monster.shootCooldown <= 0) {
                    // 发射弹幕
                    this.fireMonsterProjectile(monster);
                    monster.shootCooldown = monster.shootInterval;
                }
            }

            // 检查是否与钻头碰撞
            if (this.checkCollision(this.drill, monster)) {
                // 受到伤害
                this.takeDamage();
                this.createFlash(monster.x + monster.width / 2, monster.y + monster.height / 2);
                toRemove.push(i);
            } else if (monster.y > this.config.canvasHeight) {
                // 移除超出屏幕的怪物
                toRemove.push(i);
            }
        }

        // 批量删除
        for (let i = toRemove.length - 1; i >= 0; i--) {
            this.monsters.splice(toRemove[i], 1);
        }
    }

    // 怪物发射弹幕
    fireMonsterProjectile(monster) {
        let projectile = {
            x: monster.x + monster.width / 2 - 5,
            y: monster.y + monster.height,
            width: 10,
            height: 10,
            speed: 3,
            damage: 1,
            type: 'monster',
            vx: 0,
            vy: 3
        };
        this.projectiles.push(projectile);
    }

    // 更新弹幕
    updateProjectiles() {
        // 标记需要删除的弹幕
        const toRemove = [];
        
        // 空间分区怪物
        const monsterGrid = this.spatialPartition(this.monsters);
        
        for (let i = 0; i < this.projectiles.length; i++) {
            let projectile = this.projectiles[i];
            
            // 应用弹幕追踪技能
            let hasHoming = this.unlockedSkills.some(skill => skill.effect === 'projectileHoming');
            if (hasHoming && Math.random() < 0.3) { // 30% 几率追踪
                let nearestMonster = null;
                let minDistance = Infinity;
                
                for (let monster of this.monsters) {
                    const distance = Math.sqrt(
                        Math.pow(monster.x + monster.width / 2 - (projectile.x + projectile.width / 2), 2) +
                        Math.pow(monster.y + monster.height / 2 - (projectile.y + projectile.height / 2), 2)
                    );
                    if (distance < minDistance) {
                        minDistance = distance;
                        nearestMonster = monster;
                    }
                }
                
                if (nearestMonster) {
                    // 计算追踪角度
                    const dx = nearestMonster.x + nearestMonster.width / 2 - (projectile.x + projectile.width / 2);
                    const dy = nearestMonster.y + nearestMonster.height / 2 - (projectile.y + projectile.height / 2);
                    const angle = Math.atan2(dy, dx);
                    
                    // 应用追踪速度
                    projectile.vx = Math.cos(angle) * projectile.speed * 0.5;
                    projectile.vy = Math.sin(angle) * projectile.speed * 0.5;
                }
            }
            
            // 应用弹幕角度和速度
            if (projectile.vx && projectile.vy) {
                projectile.x += projectile.vx;
                projectile.y += projectile.vy;
            } else {
                // 应用角度到运动
                const angle = projectile.angle || 0;
                projectile.x += Math.sin(angle) * projectile.speed * 0.3;
                projectile.y -= Math.cos(angle) * projectile.speed;
            }

            // 检查是否击中怪物
            let hit = false;
            let hitCount = 0;
            
            // 获取弹幕周围的网格单元格
            const adjacentCells = this.getAdjacentCells(projectile.x, projectile.y);
            
            // 只检查相邻单元格中的怪物
            for (let cellKey of adjacentCells) {
                if (monsterGrid[cellKey]) {
                    for (let j = 0; j < monsterGrid[cellKey].length; j++) {
                        let monster = monsterGrid[cellKey][j];
                        if (this.checkCollision(projectile, monster)) {
                            monster.health -= projectile.damage;
                            if (monster.health <= 0) {
                                // 找到怪物在原始数组中的索引并删除
                                const monsterIndex = this.monsters.indexOf(monster);
                                if (monsterIndex !== -1) {
                                    this.monsters.splice(monsterIndex, 1);
                                }
                                this.gameState.score += 10;
                                
                                // 击杀怪物反馈
                                this.showKillFeedback(monster.x + monster.width / 2, monster.y + monster.height / 2);
                                
                                this.createFlash(monster.x + monster.width / 2, monster.y + monster.height / 2);
                            }
                            hitCount++;
                            
                            // 检查是否有弹幕穿透技能
                            const hasPierce = this.unlockedSkills.some(skill => skill.effect === 'projectilePierce');
                            if (!hasPierce) {
                                hit = true;
                                break;
                            }
                        }
                    }
                    if (hit) break;
                }
            }

            // 检查是否与钻头碰撞（怪物弹幕）
            if (projectile.type === 'monster' && this.checkCollision(this.drill, projectile)) {
                // 受到伤害
                this.takeDamage();
                this.createFlash(projectile.x + projectile.width / 2, projectile.y + projectile.height / 2);
                toRemove.push(i);
            }
            // 检查是否需要移除弹幕
            else if ((hit || hitCount > 3) || projectile.y < -projectile.height || projectile.x < -projectile.width || projectile.x > this.config.canvasWidth) {
                toRemove.push(i);
            }
        }

        // 批量删除并回收对象
        for (let i = toRemove.length - 1; i >= 0; i--) {
            const projectile = this.projectiles[toRemove[i]];
            this.projectiles.splice(toRemove[i], 1);
            this.recycleToPool('projectiles', projectile);
        }
    }

    // 更新粒子效果
    updateParticles() {
        // 标记需要删除的粒子
        const toRemove = [];
        for (let i = 0; i < this.particles.length; i++) {
            let particle = this.particles[i];
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.opacity -= particle.decay || 0.02;
            if (particle.opacity <= 0) {
                toRemove.push(i);
            }
        }

        // 批量删除并回收对象
        for (let i = toRemove.length - 1; i >= 0; i--) {
            const particle = this.particles[toRemove[i]];
            this.particles.splice(toRemove[i], 1);
            this.recycleToPool('particles', particle);
        }
    }

    // 检查碰撞
    /**
     * 检查两个矩形对象是否碰撞
     * @param {Object} obj1 - 第一个对象
     * @param {Object} obj2 - 第二个对象
     * @returns {boolean} - 是否碰撞
     * @description 使用轴对齐 bounding box (AABB) 碰撞检测算法
     */
    checkCollision(obj1, obj2) {
        return obj1.x < obj2.x + obj2.width &&
               obj1.x + obj1.width > obj2.x &&
               obj1.y < obj2.y + obj2.height &&
               obj1.y + obj1.height > obj2.y;
    }

    // 空间分区 - 将对象分配到网格中
    /**
     * 将对象分配到网格中，用于优化碰撞检测
     * @param {Array} objects - 对象数组
     * @param {number} cellSize - 网格单元格大小
     * @returns {Object} - 网格对象，键为单元格坐标，值为对象数组
     * @description 通过将对象分配到网格中，减少碰撞检测的次数
     */
    spatialPartition(objects, cellSize = 50) {
        const grid = {};
        
        for (let obj of objects) {
            const cellX = Math.floor(obj.x / cellSize);
            const cellY = Math.floor(obj.y / cellSize);
            const key = `${cellX},${cellY}`;
            
            if (!grid[key]) {
                grid[key] = [];
            }
            grid[key].push(obj);
        }
        
        return grid;
    }

    // 获取对象周围的网格单元格
    /**
     * 获取对象周围的网格单元格
     * @param {number} x - 对象x坐标
     * @param {number} y - 对象y坐标
     * @param {number} cellSize - 网格单元格大小
     * @returns {Array} - 周围单元格的坐标数组
     * @description 用于获取对象周围的9个网格单元格，用于碰撞检测
     */
    getAdjacentCells(x, y, cellSize = 50) {
        const cellX = Math.floor(x / cellSize);
        const cellY = Math.floor(y / cellSize);
        const cells = [];
        
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                cells.push(`${cellX + dx},${cellY + dy}`);
            }
        }
        
        return cells;
    }

    // 挖矿
    /**
     * 处理挖矿逻辑
     * @param {Object} ore - 矿石对象
     * @description 当钻头与矿石碰撞时调用，增加分数、经验和深度，创建视觉效果
     */
    mineOre(ore) {
        // 增加分数和经验
        this.gameState.score += ore.value; // 增加分数
        
        // 应用双倍经验道具
        let expGain = this.isDoubleExp ? ore.exp * 2 : ore.exp;
        
        // 应用经验加成技能
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'expBonus') {
                expGain *= 1.25;
            }
            if (skill.effect === 'blastMastery') {
                expGain *= 1.15;
            }
        }
        
        this.gameState.exp += expGain; // 增加经验
        
        this.gameState.depth += ore.value * 0.1; // 增加深度（价值的10%）

        // 检查深度变化，触发难度提升提示
        this.checkDepthMilestone();

        // 挖矿操作反馈
        this.showMiningFeedback(ore.x + ore.width / 2, ore.y + ore.height / 2, ore.value);

        // 创建闪光效果
        this.createFlash(ore.x + ore.width / 2, ore.y + ore.height / 2);

        // 创建粒子效果
        this.createParticles(ore.x + ore.width / 2, ore.y + ore.height / 2, ore.type);

        // 检查是否升级
        this.checkLevelUp();

        // 更新UI
        this.updateUI();
    }

    // 检查深度里程碑
    checkDepthMilestone() {
        const currentDepth = Math.floor(this.gameState.depth);
        const lastMilestone = this.lastDepthMilestone || 0;
        
        // 每100m触发一次难度提升提示
        if (currentDepth >= lastMilestone + 100) {
            this.lastDepthMilestone = Math.floor(currentDepth / 100) * 100;
            this.showDifficultyIncrease();
        }
    }

    // 显示难度提升提示
    showDifficultyIncrease() {
        const depth = this.lastDepthMilestone;
        const difficulty = Math.floor(depth / 100);
        
        const difficultyMessage = document.createElement('div');
        difficultyMessage.className = 'difficulty-increase';
        difficultyMessage.innerHTML = `
            <div class="difficulty-title">深度：${depth}m</div>
            <div class="difficulty-desc">难度提升！</div>
            <div class="difficulty-effects">
                <div>怪物速度 +${difficulty * 5}%</div>
                <div>怪物血量 +${difficulty * 10}%</div>
                <div>矿石收益 +${difficulty * 15}%</div>
            </div>
        `;
        
        difficultyMessage.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.9);
            border: 2px solid #ff6b6b;
            border-radius: 10px;
            padding: 30px;
            text-align: center;
            z-index: 1000;
            color: #fff;
            font-family: 'Press Start 2P', cursive;
            font-size: 14px;
            box-shadow: 0 0 30px #ff6b6b;
            animation: difficultyPulse 2s ease-in-out;
        `;
        
        // 添加动画样式
        const style = document.createElement('style');
        style.textContent = `
            @keyframes difficultyPulse {
                0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
                20% { transform: translate(-50%, -50%) scale(1.1); opacity: 1; }
                80% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
                100% { transform: translate(-50%, -50%) scale(0.8); opacity: 0; }
            }
            .difficulty-title {
                color: #ffd93d;
                margin-bottom: 10px;
            }
            .difficulty-desc {
                color: #ff6b6b;
                margin-bottom: 20px;
                font-size: 16px;
            }
            .difficulty-effects {
                text-align: left;
                font-size: 10px;
                line-height: 1.5;
            }
            .difficulty-effects div {
                margin-bottom: 5px;
            }
        `;
        document.head.appendChild(style);
        
        document.body.appendChild(difficultyMessage);
        
        // 播放难度提升音效
        this.playSound('difficulty');
        
        setTimeout(() => {
            difficultyMessage.remove();
            style.remove();
        }, 3000);
    }

    // 显示挖矿反馈
    showMiningFeedback(x, y, value) {
        // 弹出金色飘字
        this.createFloatingText(x, y, `+${value}`, '#ffd93d');
        
        // 触发屏幕轻微震动
        this.triggerVibration(50);
        
        // 播放挖矿音效
        this.playSound('mining');
        
        // 矿石爆炸粒子特效
        this.createExplosion(x, y, 15, '#ffd93d');
    }

    // 创建飘字效果
    createFloatingText(x, y, text, color) {
        const floatingText = document.createElement('div');
        floatingText.className = 'floating-text';
        floatingText.textContent = text;
        floatingText.style.cssText = `
            position: fixed;
            left: ${x}px;
            top: ${y}px;
            color: ${color};
            font-family: 'Press Start 2P', cursive;
            font-size: 12px;
            pointer-events: none;
            z-index: 1000;
            text-shadow: 0 0 5px ${color};
            animation: float-up 1s ease-out forwards;
        `;
        
        document.body.appendChild(floatingText);
        
        setTimeout(() => {
            floatingText.remove();
        }, 1000);
    }

    // 触发震动
    triggerVibration(duration) {
        if (navigator.vibrate) {
            navigator.vibrate(duration);
        }
    }

    // 创建爆炸效果
    createExplosion(x, y, particleCount, color) {
        for (let i = 0; i < particleCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 5 + 2;
            
            this.createParticle(x, y, {
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1,
                decay: 0.02,
                color: color
            });
        }
    }

    // 受到伤害
    takeDamage() {
        // 检查护盾技能是否激活
        if (this.shieldSkill.isActive) {
            // 护盾激活，免疫伤害
            this.createFlash(this.drill.x + this.drill.width / 2, this.drill.y + this.drill.height / 2);
            return;
        }

        // 应用伤害减免技能
        let damage = 1;
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'damageReduction') {
                damage *= 0.8; // 受到的伤害 -20%
            }
            if (skill.effect === 'survivalMastery') {
                damage *= 0.85; // 所有生存技能效果 +15%
            }
        }

        // 直接扣除生命值（不消耗护盾，护盾只用于主动技能）
        this.gameState.health -= damage;
        
        // 受伤操作反馈
        this.showDamageFeedback();
        
        this.createFlash(this.drill.x + this.drill.width / 2, this.drill.y + this.drill.height / 2);
        this.updateUI();

        // 检查游戏结束
        if (this.gameState.health <= 0) {
            this.gameOver();
        }
    }

    // 显示受伤反馈
    showDamageFeedback() {
        // 全屏闪红
        this.createScreenFlash('#ff0000', 0.2);
        
        // 护盾数字变红跳动
        this.animateShieldValue();
        
        // 触发强震动
        this.triggerVibration(100);
        
        // 播放受伤音效
        this.playSound('damage');
    }

    // 创建屏幕闪红效果
    createScreenFlash(color, duration) {
        const flash = document.createElement('div');
        flash.className = 'screen-flash';
        flash.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: ${color};
            opacity: 0.3;
            pointer-events: none;
            z-index: 9999;
            animation: flash-effect ${duration}s ease-out forwards;
        `;
        
        document.body.appendChild(flash);
        
        setTimeout(() => {
            flash.remove();
        }, duration * 1000);
    }

    // 护盾数字动画
    animateShieldValue() {
        const shieldElement = document.getElementById('shield');
        if (shieldElement) {
            shieldElement.style.color = '#ff0000';
            shieldElement.style.animation = 'shake 0.5s ease-in-out';
            
            setTimeout(() => {
                shieldElement.style.color = '';
                shieldElement.style.animation = '';
            }, 500);
        }
    }

    // 显示击杀反馈
    showKillFeedback(x, y) {
        // 红色爆炸粒子
        this.createExplosion(x, y, 20, '#ff0000');
        
        // 击杀收益的红色飘字
        this.createFloatingText(x, y, '+10', '#ff6b6b');
        
        // 播放击杀音效
        this.playSound('kill');
        
        // 累计击杀触发连击提示
        this.updateKillStreak();
    }

    // 累计击杀
    updateKillStreak() {
        if (!this.killStreak) {
            this.killStreak = 0;
        }
        this.killStreak++;
        
        // 每5连击显示一次连击提示
        if (this.killStreak % 5 === 0) {
            this.showStreakMessage(this.killStreak);
        }
    }

    // 显示连击提示
    showStreakMessage(streak) {
        const streakMessage = document.createElement('div');
        streakMessage.className = 'streak-message';
        streakMessage.textContent = `${streak}连击！`;
        streakMessage.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: #ff6b6b;
            font-family: 'Press Start 2P', cursive;
            font-size: 24px;
            pointer-events: none;
            z-index: 1000;
            text-shadow: 0 0 10px #ff6b6b;
            animation: pulse 1s ease-in-out forwards;
        `;
        
        document.body.appendChild(streakMessage);
        
        setTimeout(() => {
            streakMessage.remove();
        }, 1000);
    }

    // 检查护盾恢复
    checkShieldRegen() {
        // 检查是否有护盾恢复技能
        const hasShieldRegen = this.unlockedSkills.some(skill => skill.effect === 'shieldRegen');
        if (hasShieldRegen) {
            // 每10秒恢复1点护盾
            if (!this.lastShieldRegen) this.lastShieldRegen = Date.now();
            const now = Date.now();
            if (now - this.lastShieldRegen >= 10000) {
                // 应用护盾强化技能
                let maxShield = this.config.initialShield;
                for (let skill of this.unlockedSkills) {
                    if (skill.effect === 'shieldMax') {
                        maxShield += 1; // 护盾最大值 +1
                    }
                }

                // 恢复护盾但不超过最大值
                if (this.gameState.shield < maxShield) {
                    this.gameState.shield += 1;
                    this.updateUI();
                }
                this.lastShieldRegen = now;
            }
        }
    }

    // 检查升级
    checkLevelUp() {
        if (this.gameState.exp >= this.config.expThreshold) {
            this.gameState.exp -= this.config.expThreshold;
            this.gameState.level++;
            
            // 播放升级音效
            this.playSound('levelUp');
            
            // 等级数字跳动放大
            this.animateLevelUp();
            
            this.showLevelUpPanel();
        }
    }

    // 等级升级动画
    animateLevelUp() {
        const levelElement = document.createElement('div');
        levelElement.className = 'level-up-animation';
        levelElement.textContent = `Lv.${this.gameState.level}`;
        levelElement.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: #ffd93d;
            font-family: 'Press Start 2P', cursive;
            font-size: 48px;
            pointer-events: none;
            z-index: 1000;
            text-shadow: 0 0 20px #ffd93d;
            animation: levelUp 1s ease-out forwards;
        `;
        
        // 添加动画样式
        const style = document.createElement('style');
        style.textContent = `
            @keyframes levelUp {
                0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
                50% { transform: translate(-50%, -50%) scale(1.5); opacity: 1; }
                100% { transform: translate(-50%, -50%) scale(1); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
        
        document.body.appendChild(levelElement);
        
        setTimeout(() => {
            levelElement.remove();
            style.remove();
        }, 1000);
    }

    // 显示升级面板
    showLevelUpPanel() {
        // 暂停游戏
        this.gameState.isPlaying = false;

        // 生成3个随机技能
        let skillOptions = this.generateSkillOptions();
        let skillGrid = document.getElementById('skill-grid');
        skillGrid.innerHTML = '';

        // 创建技能选项
        skillOptions.forEach((skill, index) => {
            let skillItem = document.createElement('div');
            skillItem.className = 'skill-item';
            skillItem.innerHTML = `
                <div class="skill-name">${skill.name}</div>
                <div class="skill-desc">${skill.desc}</div>
            `;
            skillItem.addEventListener('click', () => {
                this.selectSkill(skill);
            });
            skillGrid.appendChild(skillItem);
        });

        // 显示面板
        document.getElementById('level-up-panel').style.display = 'block';
    }

    // 生成技能选项
    generateSkillOptions() {
        let allSkills = [];
        for (let category in this.skills) {
            allSkills = allSkills.concat(this.skills[category]);
        }

        // 随机选择3个技能
        let selected = [];
        while (selected.length < 3 && allSkills.length > 0) {
            let randomIndex = Math.floor(Math.random() * allSkills.length);
            selected.push(allSkills[randomIndex]);
            allSkills.splice(randomIndex, 1);
        }

        return selected;
    }

    // 选择技能
    selectSkill(skill) {
        this.unlockedSkills.push(skill);
        document.getElementById('level-up-panel').style.display = 'none';
        
        // 应用技能的即时效果
        if (skill.effect === 'healthMax') {
            this.gameState.maxHealth += 1;
            this.gameState.health += 1; // 同时增加当前生命值
        }
        if (skill.effect === 'shieldMax') {
            this.gameState.maxShield += 1;
            this.gameState.shield += 1; // 同时增加当前护盾
        }
        
        // 技能解锁即时强反馈
        this.showSkillUnlockFeedback(skill);
        
        // 触发全屏烟花特效
        this.createFireworks();
        
        // 更新已激活技能栏
        this.updateSkillsBar();
        
        // 更新UI
        this.updateUI();
        
        this.gameState.isPlaying = true;
    }

    // 创建烟花特效
    createFireworks() {
        for (let i = 0; i < 50; i++) {
            setTimeout(() => {
                const x = Math.random() * this.config.canvasWidth;
                const y = Math.random() * this.config.canvasHeight;
                
                this.createExplosion(x, y, 10, this.getRandomColor());
            }, i * 50);
        }
    }

    // 获取随机颜色
    getRandomColor() {
        const colors = ['#ffd93d', '#4dabf7', '#51cf66', '#ff6b6b', '#9775fa'];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    // 显示技能解锁反馈
    showSkillUnlockFeedback(skill) {
        // 创建技能解锁提示元素
        const feedback = document.createElement('div');
        feedback.className = 'skill-unlock-feedback';
        feedback.innerHTML = `
            <div class="skill-unlock-title">技能解锁！</div>
            <div class="skill-unlock-name">${skill.name}</div>
            <div class="skill-unlock-desc">${skill.desc}</div>
        `;
        
        // 添加到页面
        document.body.appendChild(feedback);
        
        // 添加样式
        feedback.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.9);
            border: 2px solid #ffd93d;
            border-radius: 10px;
            padding: 30px;
            text-align: center;
            z-index: 1000;
            color: #fff;
            font-family: 'Press Start 2P', cursive;
            font-size: 14px;
            box-shadow: 0 0 30px #ffd93d;
            animation: skillUnlock 2s ease-in-out;
        `;
        
        // 添加动画
        const style = document.createElement('style');
        style.textContent = `
            @keyframes skillUnlock {
                0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
                20% { transform: translate(-50%, -50%) scale(1.2); opacity: 1; }
                80% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
                100% { transform: translate(-50%, -50%) scale(0.8); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
        
        // 触发对应技能的演示特效
        this.playSkillDemoEffect(skill);
        
        // 播放升级音效
        this.playSound('levelUp');
        
        // 2秒后移除
        setTimeout(() => {
            feedback.remove();
            style.remove();
        }, 2000);
    }

    // 播放技能演示特效
    playSkillDemoEffect(skill) {
        // 根据技能类型创建不同的演示特效
        switch(skill.effect) {
            case 'miningRange':
                // 挖矿范围特效
                for (let i = 0; i < 8; i++) {
                    setTimeout(() => {
                        this.createFlash(this.drill.x + this.drill.width / 2, this.drill.y + this.drill.height / 2);
                    }, i * 100);
                }
                break;
            case 'projectileCount':
                // 弹幕数量特效
                this.fireProjectiles();
                break;
            case 'shieldRegen':
                // 护盾恢复特效
                this.createFlash(this.drill.x + this.drill.width / 2, this.drill.y + this.drill.height / 2);
                break;
        }
    }

    // 播放音效
    playSound(type) {
        // 初始化音频上下文
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        // 如果音频上下文被暂停，尝试恢复
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
        
        // 根据音效类型生成不同的声音
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // 根据音效类型设置不同的参数
        switch(type) {
            case 'mining':
                oscillator.frequency.value = 800;
                oscillator.type = 'sine';
                gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.1);
                break;
            case 'damage':
                oscillator.frequency.value = 200;
                oscillator.type = 'sawtooth';
                gainNode.gain.setValueAtTime(0.4, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
                break;
            case 'kill':
                oscillator.frequency.value = 500;
                oscillator.type = 'square';
                gainNode.gain.setValueAtTime(0.2, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.2);
                break;
            case 'levelUp':
                oscillator.frequency.value = 600;
                oscillator.type = 'triangle';
                gainNode.gain.setValueAtTime(0.4, this.audioContext.currentTime);
                oscillator.frequency.linearRampToValueAtTime(1200, this.audioContext.currentTime + 0.3);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.5);
                break;
            case 'powerUp':
                oscillator.frequency.value = 700;
                oscillator.type = 'sine';
                gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
                oscillator.frequency.linearRampToValueAtTime(900, this.audioContext.currentTime + 0.2);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
                break;
            case 'difficulty':
                oscillator.frequency.value = 150;
                oscillator.type = 'square';
                gainNode.gain.setValueAtTime(0.25, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.4);
                break;
            default:
                oscillator.frequency.value = 440;
                oscillator.type = 'sine';
                gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.2);
        }
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.5);
    }

    // 更新已激活技能栏
    updateSkillsBar() {
        const skillsContainer = document.getElementById('skills-container');
        if (!skillsContainer) return;
        
        // 清空容器
        skillsContainer.innerHTML = '';
        
        // 添加已解锁的技能
        for (let skill of this.unlockedSkills) {
            const skillElement = document.createElement('div');
            skillElement.className = 'skill-icon';
            skillElement.textContent = skill.name;
            skillsContainer.appendChild(skillElement);
        }
    }

    // 游戏结束
    gameOver() {
        this.gameState.isPlaying = false;

        // 计算矿石碎片奖励
        const oreFragments = this.calculateOreFragments();

        // 更新最高分和最深记录
        if (this.gameState.score > this.gameState.highScore) {
            this.gameState.highScore = this.gameState.score;
            this.setStoredValue('highScore', this.gameState.highScore);
        }

        if (this.gameState.depth > this.gameState.deepestRecord) {
            this.gameState.deepestRecord = this.gameState.depth;
            this.setStoredValue('deepestRecord', this.gameState.deepestRecord);
        }

        // 更新矿石碎片
        this.updateOreFragments(oreFragments);

        // 更新游戏结束面板
        document.getElementById('final-depth').textContent = `${Math.floor(this.gameState.depth)}m`;
        document.getElementById('final-score').textContent = this.gameState.score;
        document.getElementById('high-score').textContent = this.gameState.highScore;
        document.getElementById('deepest-record').textContent = `${Math.floor(this.gameState.deepestRecord)}m`;
        document.getElementById('earned-shards').textContent = oreFragments;
        document.getElementById('ore-fragments').textContent = this.getOreFragments();

        // 显示游戏结束面板
        document.getElementById('game-over-panel').style.display = 'block';
    }

    // 计算矿石碎片
    calculateOreFragments() {
        // 根据分数和深度计算碎片
        const scoreFragments = Math.floor(this.gameState.score / 100);
        const depthFragments = Math.floor(this.gameState.depth / 10);
        return scoreFragments + depthFragments;
    }

    // 更新矿石碎片
    updateOreFragments(amount) {
        const currentFragments = this.getStoredValue('oreFragments', 0);
        const newFragments = currentFragments + amount;
        this.setStoredValue('oreFragments', newFragments);
    }

    // 获取矿石碎片
    getOreFragments() {
        return this.getStoredValue('oreFragments', 0);
    }

    // 创建闪光效果
    createFlash(x, y) {
        // 从对象池获取特效对象
        const effect = this.getFromPool('effects', {
            x: x,
            y: y,
            time: 0,
            duration: 0.5
        });
        
        this.effects.push(effect);
    }

    // 创建单个粒子
    createParticle(x, y, options) {
        // 从对象池获取粒子对象
        const particle = this.getFromPool('particles', {
            x: x,
            y: y,
            vx: options.vx || 0,
            vy: options.vy || 0,
            opacity: options.life || 1,
            decay: options.decay || 0.02,
            color: options.color || '#ffd93d'
        });
        
        this.particles.push(particle);
    }

    // 创建粒子效果
    createParticles(x, y, type) {
        for (let i = 0; i < 8; i++) {
            // 从对象池获取粒子对象
            const particle = this.getFromPool('particles', {
                x: x,
                y: y,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                opacity: 1,
                type: type
            });
            
            this.particles.push(particle);
        }
    }

    // 发射弹幕
    fireProjectiles() {
        // 基础弹幕数量
        let count = 1;
        
        // 检查是否有增加弹幕数量的技能
        for (let skill of this.unlockedSkills) {
            if (skill.effect === 'projectileCount') {
                count++;
            }
        }

        // 发射弹幕
        for (let i = 0; i < count; i++) {
            let angle = (i - (count - 1) / 2) * 0.1;
            let speed = 8;
            
            // 检查是否有增加弹幕速度的技能
            for (let skill of this.unlockedSkills) {
                if (skill.effect === 'projectileSpeed') {
                    speed *= 1.2;
                }
            }
            
            let damage = 1;
            // 检查是否有增加弹幕伤害的技能
            for (let skill of this.unlockedSkills) {
                if (skill.effect === 'projectileDamage') {
                    damage *= 1.3;
                }
            }
            
            // 从对象池获取弹幕对象
            const projectile = this.getFromPool('projectiles', {
                x: this.drill.x + this.drill.width / 2 - 5,
                y: this.drill.y,
                width: 10,
                height: 20,
                speed: speed,
                damage: damage,
                angle: angle
            });
            
            this.projectiles.push(projectile);
        }
    }

    // 绘制钻头
    drawDrill() {
        const size = this.drill.width;
        const x = this.drill.x;
        const y = this.drill.y;
        
        // 检查是否有挖矿范围技能
        const hasMiningRange = this.unlockedSkills.some(skill => skill.effect === 'miningRange');
        if (hasMiningRange) {
            // 计算挖矿范围
            let miningRange = 1;
            for (let skill of this.unlockedSkills) {
                if (skill.effect === 'miningRange') {
                    miningRange *= 1.2;
                }
                if (skill.effect === 'blastMastery') {
                    miningRange *= 1.15;
                }
            }
            
            // 绘制挖矿范围光圈
            this.ctx.shadowColor = '#ffd93d';
            this.ctx.shadowBlur = 20;
            this.ctx.fillStyle = 'rgba(255, 217, 61, 0.3)';
            this.ctx.beginPath();
            this.ctx.arc(x + size / 2, y + size / 2, size * miningRange / 2, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
        }
        
        // 绘制钻头主体（真实钻头造型）
        this.ctx.fillStyle = '#ffd93d';
        this.drawRoundedRect(x, y, size, size, 5);
        
        // 钻头中心
        this.ctx.fillStyle = '#ff9234';
        this.drawRoundedRect(x + size * 0.3, y + size * 0.3, size * 0.4, size * 0.4, 3);
        
        // 钻头钻头部分
        this.ctx.fillStyle = '#333';
        this.ctx.beginPath();
        this.ctx.moveTo(x + size * 0.2, y + size * 0.2);
        this.ctx.lineTo(x + size * 0.8, y + size * 0.2);
        this.ctx.lineTo(x + size * 0.7, y + size * 0.3);
        this.ctx.lineTo(x + size * 0.3, y + size * 0.3);
        this.ctx.closePath();
        this.ctx.fill();
        
        // 检查是否有弹幕技能
        const hasProjectileSkill = this.unlockedSkills.some(skill => skill.effect.startsWith('projectile'));
        if (hasProjectileSkill) {
            // 绘制炮口
            let projectileCount = 1;
            for (let skill of this.unlockedSkills) {
                if (skill.effect === 'projectileCount') {
                    projectileCount++;
                }
            }
            
            // 绘制对应数量的炮口
            for (let i = 0; i < projectileCount; i++) {
                const cannonX = x + size * (0.3 + i * 0.4 / (projectileCount - 1));
                this.ctx.fillStyle = '#4dabf7';
                this.ctx.beginPath();
                this.ctx.arc(cannonX, y - 5, 3, 0, Math.PI * 2);
                this.ctx.fill();
            }
        }
        
        // 检查护盾技能是否激活
        if (this.shieldSkill.isActive) {
            // 绘制激活的护盾效果
            this.ctx.shadowColor = '#51cf66';
            this.ctx.shadowBlur = 30;
            this.ctx.strokeStyle = 'rgba(81, 207, 102, 0.8)';
            this.ctx.lineWidth = 4;
            this.ctx.beginPath();
            this.ctx.arc(x + size / 2, y + size / 2, size * 1.2, 0, Math.PI * 2);
            this.ctx.stroke();
            
            // 绘制内部护盾
            this.ctx.fillStyle = 'rgba(81, 207, 102, 0.2)';
            this.ctx.beginPath();
            this.ctx.arc(x + size / 2, y + size / 2, size * 0.8, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
        } else if (this.unlockedSkills.some(skill => skill.effect.startsWith('shield'))) {
            // 检查是否有护盾技能
            // 绘制护盾效果
            this.ctx.shadowColor = '#4ecdc4';
            this.ctx.shadowBlur = 15;
            this.ctx.strokeStyle = 'rgba(78, 205, 196, 0.6)';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.arc(x + size / 2, y + size / 2, size * 0.6, 0, Math.PI * 2);
            this.ctx.stroke();
            this.ctx.shadowBlur = 0;
        }
    }

    // 绘制矿石
    drawOres() {
        for (let ore of this.ores) {
            // 矿石大小根据稀有度调整
            let size = ore.width;
            switch(ore.type) {
                case 'soil':
                    size = 20;
                    break;
                case 'copper':
                    size = 22;
                    break;
                case 'crystal':
                    size = 24;
                    break;
                case 'lava':
                    size = 26;
                    break;
            }
            
            // 矿石浮动动画
            let offsetY = Math.sin(Date.now() * 0.001 + ore.x) * 2;
            
            // 绘制矿石
            switch(ore.type) {
                case 'soil':
                    // 棕色带金色光点
                    this.ctx.fillStyle = '#3d2314';
                    this.drawRoundedRect(ore.x, ore.y + offsetY, size, size, 4);
                    // 金色光点
                    this.ctx.fillStyle = 'rgba(255, 215, 0, 0.6)';
                    for (let i = 0; i < 3; i++) {
                        let glowX = ore.x + Math.random() * size;
                        let glowY = ore.y + offsetY + Math.random() * size;
                        this.ctx.beginPath();
                        this.ctx.arc(glowX, glowY, 2, 0, Math.PI * 2);
                        this.ctx.fill();
                    }
                    break;
                case 'copper':
                    // 铜色金属质感
                    this.ctx.fillStyle = '#b87333';
                    this.drawRoundedRect(ore.x, ore.y + offsetY, size, size, 4);
                    // 金属光泽
                    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
                    this.ctx.beginPath();
                    this.ctx.moveTo(ore.x, ore.y + offsetY);
                    this.ctx.lineTo(ore.x + size, ore.y + offsetY + size);
                    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
                    this.ctx.lineWidth = 2;
                    this.ctx.stroke();
                    break;
                case 'crystal':
                    // 冰蓝色自发光
                    this.ctx.fillStyle = '#4ecdc4';
                    this.drawRoundedRect(ore.x, ore.y + offsetY, size, size, 4);
                    // 发光效果
                    this.ctx.shadowColor = '#4ecdc4';
                    this.ctx.shadowBlur = 10;
                    this.ctx.fillStyle = '#4ecdc4';
                    this.drawRoundedRect(ore.x, ore.y + offsetY, size, size, 4);
                    this.ctx.shadowBlur = 0;
                    break;
                case 'lava':
                    // 橙红色自发光
                    this.ctx.fillStyle = '#ff6b6b';
                    this.drawRoundedRect(ore.x, ore.y + offsetY, size, size, 4);
                    // 发光效果
                    this.ctx.shadowColor = '#ff6b6b';
                    this.ctx.shadowBlur = 10;
                    this.ctx.fillStyle = '#ff6b6b';
                    this.drawRoundedRect(ore.x, ore.y + offsetY, size, size, 4);
                    this.ctx.shadowBlur = 0;
                    // 熔岩流动效果
                    this.ctx.fillStyle = 'rgba(255, 107, 107, 0.6)';
                    for (let i = 0; i < 2; i++) {
                        let lavaX = ore.x + Math.random() * size;
                        let lavaY = ore.y + offsetY + Math.random() * size;
                        this.ctx.beginPath();
                        this.ctx.arc(lavaX, lavaY, 3, 0, Math.PI * 2);
                        this.ctx.fill();
                    }
                    break;
            }
        }
    }

    // 绘制圆角矩形
    drawRoundedRect(x, y, width, height, radius) {
        this.ctx.beginPath();
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.quadraticCurveTo(x, y, x + radius, y);
        this.ctx.fill();
    }

    // 绘制怪物
    drawMonsters() {
        for (let monster of this.monsters) {
            // 怪物大小根据深度调整
            let size = monster.width;
            switch(monster.type) {
                case 'soil':
                    size = 30;
                    break;
                case 'copper':
                    size = 32;
                    break;
                case 'crystal':
                    size = 34;
                    break;
                case 'lava':
                    size = 36;
                    break;
                case 'elite':
                    size = 40;
                    break;
            }
            
            // 怪物抖动动画
            let offsetX = Math.sin(Date.now() * 0.005 + monster.x) * 1;
            let offsetY = Math.sin(Date.now() * 0.005 + monster.y) * 1;
            
            // 计算与钻头的距离
            let distanceToDrill = Math.sqrt(
                Math.pow(monster.x + size / 2 - (this.drill.x + this.drill.width / 2), 2) +
                Math.pow(monster.y + size / 2 - (this.drill.y + this.drill.height / 2), 2)
            );
            
            // 危险预警光圈
            if (distanceToDrill < 100) {
                let alpha = 1 - distanceToDrill / 100;
                this.ctx.fillStyle = `rgba(255, 0, 0, ${alpha * 0.3})`;
                this.ctx.beginPath();
                this.ctx.arc(monster.x + size / 2, monster.y + size / 2, size * 1.5, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            // 红色外发光边框
            this.ctx.shadowColor = '#ff0000';
            this.ctx.shadowBlur = 15;
            
            // 绘制怪物
            switch(monster.type) {
                case 'soil':
                    this.ctx.fillStyle = '#6b4423';
                    break;
                case 'copper':
                    this.ctx.fillStyle = '#d4a76a';
                    break;
                case 'crystal':
                    this.ctx.fillStyle = '#7ed6df';
                    break;
                case 'lava':
                    this.ctx.fillStyle = '#ff8787';
                    break;
                case 'elite':
                    this.ctx.fillStyle = '#ff6b6b';
                    break;
            }
            this.ctx.fillRect(monster.x + offsetX, monster.y + offsetY, size, size);
            this.ctx.shadowBlur = 0;
            
            // 红色外发光边框
            this.ctx.strokeStyle = 'rgba(255, 0, 0, 0.8)';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(monster.x + offsetX, monster.y + offsetY, size, size);
            
            // 怪物眼睛（攻击性表情）
            this.ctx.fillStyle = '#000';
            this.ctx.fillRect(monster.x + offsetX + 5, monster.y + offsetY + 5, 5, 5);
            this.ctx.fillRect(monster.x + offsetX + size - 10, monster.y + offsetY + 5, 5, 5);
            
            // 怪物嘴巴（攻击性表情）
            this.ctx.fillStyle = '#000';
            this.ctx.fillRect(monster.x + offsetX + size / 2 - 5, monster.y + offsetY + size - 10, 10, 3);
            
            // 绘制生命条
            if (monster.hasHealthBar) {
                const healthBarWidth = size;
                const healthBarHeight = 4;
                const healthPercentage = monster.health / monster.maxHealth;
                
                // 生命条背景
                this.ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
                this.ctx.fillRect(monster.x + offsetX, monster.y + offsetY - 8, healthBarWidth, healthBarHeight);
                
                // 生命条填充
                this.ctx.fillStyle = healthPercentage > 0.5 ? '#51cf66' : healthPercentage > 0.25 ? '#ffd43b' : '#ff6b6b';
                this.ctx.fillRect(monster.x + offsetX, monster.y + offsetY - 8, healthBarWidth * healthPercentage, healthBarHeight);
                
                // 生命条边框
                this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
                this.ctx.lineWidth = 1;
                this.ctx.strokeRect(monster.x + offsetX, monster.y + offsetY - 8, healthBarWidth, healthBarHeight);
            }
        }
    }

    // 绘制弹幕
    drawProjectiles() {
        for (let projectile of this.projectiles) {
            // 怪物弹幕特殊处理
            if (projectile.type === 'monster') {
                // 红色自发光设计
                this.ctx.shadowColor = '#ff6b6b';
                this.ctx.shadowBlur = 10;
                this.ctx.fillStyle = '#ff6b6b';
                
                // 怪物弹幕：圆形
                this.ctx.beginPath();
                this.ctx.arc(projectile.x + projectile.width / 2, projectile.y + projectile.height / 2, projectile.width / 2, 0, Math.PI * 2);
                this.ctx.fill();
            } else {
                // 玩家弹幕：亮蓝色自发光设计
                this.ctx.shadowColor = '#4dabf7';
                this.ctx.shadowBlur = 10;
                this.ctx.fillStyle = '#4dabf7';
                
                // 不同技能的弹幕有专属造型
                if (this.unlockedSkills.some(skill => skill.effect === 'projectileHoming')) {
                    // 追踪弹幕：三角形
                    this.ctx.beginPath();
                    this.ctx.moveTo(projectile.x + projectile.width / 2, projectile.y);
                    this.ctx.lineTo(projectile.x, projectile.y + projectile.height);
                    this.ctx.lineTo(projectile.x + projectile.width, projectile.y + projectile.height);
                    this.ctx.closePath();
                    this.ctx.fill();
                } else if (this.unlockedSkills.some(skill => skill.effect === 'projectilePierce')) {
                    // 穿透弹幕：菱形
                    this.ctx.beginPath();
                    this.ctx.moveTo(projectile.x + projectile.width / 2, projectile.y);
                    this.ctx.lineTo(projectile.x + projectile.width, projectile.y + projectile.height / 2);
                    this.ctx.lineTo(projectile.x + projectile.width / 2, projectile.y + projectile.height);
                    this.ctx.lineTo(projectile.x, projectile.y + projectile.height / 2);
                    this.ctx.closePath();
                    this.ctx.fill();
                } else {
                    // 普通弹幕：矩形
                    this.ctx.fillRect(projectile.x, projectile.y, projectile.width, projectile.height);
                }
            }
            
            this.ctx.shadowBlur = 0;
        }
    }

    // 绘制粒子
    drawParticles() {
        for (let particle of this.particles) {
            // 如果粒子有 color 属性，使用它
            if (particle.color) {
                // 将 hex 颜色转换为 rgba
                let r = parseInt(particle.color.slice(1, 3), 16);
                let g = parseInt(particle.color.slice(3, 5), 16);
                let b = parseInt(particle.color.slice(5, 7), 16);
                this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${particle.opacity})`;
            } else {
                // 否则使用原来的逻辑
                switch(particle.type) {
                    case 'soil':
                        this.ctx.fillStyle = `rgba(61, 35, 20, ${particle.opacity})`;
                        break;
                    case 'copper':
                        this.ctx.fillStyle = `rgba(184, 115, 51, ${particle.opacity})`;
                        break;
                    case 'crystal':
                        this.ctx.fillStyle = `rgba(78, 205, 196, ${particle.opacity})`;
                        break;
                    case 'lava':
                        this.ctx.fillStyle = `rgba(255, 107, 107, ${particle.opacity})`;
                        break;
                }
            }
            this.ctx.fillRect(particle.x, particle.y, 4, 4);
        }
    }

    // 绘制闪光效果
    drawEffects() {
        // 标记需要删除的效果
        const toRemove = [];
        
        for (let i = 0; i < this.effects.length; i++) {
            let effect = this.effects[i];
            let alpha = 1 - effect.time / effect.duration;
            this.ctx.fillStyle = `rgba(255, 217, 61, ${alpha})`;
            this.ctx.beginPath();
            this.ctx.arc(effect.x, effect.y, 20 * (1 - effect.time / effect.duration), 0, Math.PI * 2);
            this.ctx.fill();
            effect.time += 0.016;
            
            if (effect.time >= effect.duration) {
                toRemove.push(i);
            }
        }
        
        // 批量删除并回收对象
        for (let i = toRemove.length - 1; i >= 0; i--) {
            const effect = this.effects[toRemove[i]];
            this.effects.splice(toRemove[i], 1);
            this.recycleToPool('effects', effect);
        }
    }

    // 绘制背景
    drawBackground() {
        const width = this.config.canvasWidth;
        const height = this.config.canvasHeight;
        
        // 图层效果
        let layer = this.getOreTypeByDepth(this.gameState.depth);
        
        // 不同地层的背景色
        switch(layer) {
            case 'soil':
                // 土层：深棕色
                this.ctx.fillStyle = '#1a100a';
                this.ctx.fillRect(0, 0, width, height);
                // 纹理效果
                this.drawLayerTexture('#3d2314', 0.1);
                break;
            case 'copper':
                // 铜矿层：铜棕色
                this.ctx.fillStyle = '#2a1a10';
                this.ctx.fillRect(0, 0, width, height);
                // 纹理效果
                this.drawLayerTexture('#b87333', 0.1);
                break;
            case 'crystal':
                // 水晶层：深蓝色
                this.ctx.fillStyle = '#0a1a2a';
                this.ctx.fillRect(0, 0, width, height);
                // 纹理效果
                this.drawLayerTexture('#4ecdc4', 0.15);
                // 水晶光点效果
                this.drawCrystalGlow();
                break;
            case 'lava':
                // 熔岩层：暗红色
                this.ctx.fillStyle = '#2a0a0a';
                this.ctx.fillRect(0, 0, width, height);
                // 纹理效果
                this.drawLayerTexture('#ff6b6b', 0.2);
                // 熔岩流动效果
                this.drawLavaFlow();
                break;
        }
    }

    // 绘制图层纹理
    drawLayerTexture(color, opacity) {
        const width = this.config.canvasWidth;
        const height = this.config.canvasHeight;
        
        // 绘制随机纹理
        this.ctx.fillStyle = `${color}${Math.floor(opacity * 255).toString(16).padStart(2, '0')}`;
        for (let i = 0; i < 50; i++) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const size = Math.random() * 10 + 5;
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }

    // 绘制水晶光点效果
    drawCrystalGlow() {
        const width = this.config.canvasWidth;
        const height = this.config.canvasHeight;
        
        // 绘制随机水晶光点
        for (let i = 0; i < 20; i++) {
            const x = Math.random() * width;
            const y = Math.random() * height;
            const size = Math.random() * 3 + 1;
            
            // 外层光晕
            this.ctx.shadowColor = '#4ecdc4';
            this.ctx.shadowBlur = 10;
            this.ctx.fillStyle = 'rgba(78, 205, 196, 0.6)';
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
        }
    }

    // 绘制熔岩流动效果
    drawLavaFlow() {
        const width = this.config.canvasWidth;
        const height = this.config.canvasHeight;
        
        // 绘制熔岩流动效果
        this.ctx.strokeStyle = 'rgba(255, 107, 107, 0.5)';
        this.ctx.lineWidth = 2;
        
        for (let i = 0; i < 5; i++) {
            const startY = i * height / 5;
            this.ctx.beginPath();
            this.ctx.moveTo(0, startY);
            
            for (let x = 0; x < width; x += 20) {
                const y = startY + Math.sin(x * 0.01 + Date.now() * 0.001) * 10;
                this.ctx.lineTo(x, y);
            }
            
            this.ctx.stroke();
        }
    }

    // 游戏主循环
    /**
     * 游戏主循环，处理游戏逻辑更新和渲染
     * @param {number} timestamp - 时间戳
     * @description 每帧调用一次，处理游戏状态更新、对象生成、碰撞检测和渲染
     */
    gameLoop(timestamp) {
        // 计算时间增量（转换为秒）
        if (!this.lastTime) this.lastTime = timestamp;
        this.deltaTime = (timestamp - this.lastTime) / 1000; 
        // 限制时间增量，避免大延迟导致的游戏速度异常
        this.deltaTime = Math.min(this.deltaTime, 0.1);
        this.lastTime = timestamp;
        
        if (this.gameState.isPlaying) {
            // 增加生成频率
            if (Math.random() < 0.3) { // 增加矿石生成频率
                this.generateOres(); // 生成矿石
            }
            if (Math.random() < 0.1) { // 增加怪物生成频率
                this.generateMonsters(); // 生成怪物
            }
            
            // 更新护盾技能状态
            this.updateShieldSkill(timestamp);
            
            // 更新游戏对象
            this.updateDrill(); // 更新钻头位置
            this.updateOres(); // 更新矿石位置和碰撞检测
            this.updateMonsters(); // 更新怪物位置和碰撞检测
            this.updateProjectiles(); // 更新弹幕位置和碰撞检测
            this.updateParticles(); // 更新粒子效果
            this.updatePowerUps(); // 更新道具
            
            // 检查护盾恢复
            this.checkShieldRegen();
            
            // 定期发射弹幕
            if (Math.random() < 0.15) { // 增加弹幕发射频率
                this.fireProjectiles();
            }
        }
        
        // 绘制游戏（优化渲染顺序，确保钻头在最上层）
        this.drawBackground(); // 绘制背景
        this.drawOres(); // 绘制矿石
        this.drawPowerUps(); // 绘制道具
        this.drawMonsters(); // 绘制怪物
        this.drawProjectiles(); // 绘制弹幕
        this.drawDrill(); // 绘制钻头（在中间层）
        this.drawParticles(); // 绘制粒子效果（在上层）
        this.drawEffects(); // 绘制闪光效果（在最上层）
        
        // 继续游戏循环
        requestAnimationFrame((timestamp) => this.gameLoop(timestamp));
    }
}

// 初始化游戏
window.addEventListener('DOMContentLoaded', () => {
    const game = new Game();
    game.initGame();
});