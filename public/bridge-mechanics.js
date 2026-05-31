// ============================================================================
// 古桥力学框架 - Ancient Bridge Mechanics Framework
// ----------------------------------------------------------------------------
// 模块化架构：
//   1. BridgeGeometry      - 几何参数管理与计算
//   2. ThrustLine          - 推力线分析与几何相关存储
//   3. MortarHardening     - 砂浆硬化时间-强度模型
//   4. SettlementCalculator - 沉降计算引擎
//   5. StructuralAnalysis  - 统一结构分析框架
// ============================================================================

// ============================================================================
// 1. BridgeGeometry - 桥型几何管理
// 负责：拱的几何参数计算、石块形状生成、坐标转换
// ============================================================================
class BridgeGeometry {
    constructor(params = {}) {
        this.span = params.span || 20;
        this.riseSpanRatio = params.riseSpanRatio || 0.3;
        this.stoneCount = params.stoneCount || 21;
        this.stoneThickness = params.stoneThickness || 1.5;
        this.originY = params.originY || 0;
        this.scale = params.scale || 1;

        this.rise = 0;
        this.radius = 0;
        this.centerX = 0;
        this.centerY = 0;
        this.totalAngle = 0;
        this.stoneAngle = 0;
        this.startAngle = 0;
        this.innerRadius = 0;

        this.stones = [];
        this.scaffolding = [];

        this.recalculate();
    }

    update(params) {
        Object.assign(this, params);
        this.recalculate();
    }

    recalculate() {
        this.rise = this.span * this.riseSpanRatio;
        this.radius = (this.span * this.span / 4 + this.rise * this.rise) / (2 * this.rise);
        this.centerY = this.originY / this.scale - (this.radius - this.rise);
        this.centerX = 0;
        this.innerRadius = this.radius - this.stoneThickness;

        this.totalAngle = 2 * Math.asin((this.span / 2) / this.radius);
        this.stoneAngle = this.totalAngle / this.stoneCount;
        this.startAngle = -Math.PI / 2 - this.totalAngle / 2;

        this.generateStones();
        this.generateScaffolding();
    }

    generateStones() {
        this.stones = [];
        for (let i = 0; i < this.stoneCount; i++) {
            const angle1 = this.startAngle + i * this.stoneAngle;
            const angle2 = this.startAngle + (i + 1) * this.stoneAngle;
            const midAngle = (angle1 + angle2) / 2;

            const points = [
                { x: this.centerX + this.radius * Math.cos(angle1), y: this.centerY + this.radius * Math.sin(angle1) },
                { x: this.centerX + this.radius * Math.cos(angle2), y: this.centerY + this.radius * Math.sin(angle2) },
                { x: this.centerX + this.innerRadius * Math.cos(angle2), y: this.centerY + this.innerRadius * Math.sin(angle2) },
                { x: this.centerX + this.innerRadius * Math.cos(angle1), y: this.centerY + this.innerRadius * Math.sin(angle1) }
            ];

            const centroidX = points.reduce((sum, p) => sum + p.x, 0) / 4;
            const centroidY = points.reduce((sum, p) => sum + p.y, 0) / 4;

            this.stones.push({
                id: i,
                points: points,
                centroid: { x: centroidX, y: centroidY },
                angle: midAngle,
                isKeyStone: i === Math.floor(this.stoneCount / 2),
                isPlaced: false,
                settlement: 0,
                additionalSettlement: 0,
                forces: { normal: 0, friction: 0, shear: 0, compression: 0 }
            });
        }
    }

    generateScaffolding() {
        this.scaffolding = [];
        const poleCount = Math.floor(this.span / 3) + 1;
        const poleSpacing = this.span / (poleCount - 1);

        for (let i = 0; i < poleCount; i++) {
            const x = -this.span / 2 + i * poleSpacing;
            const archHeight = Math.sqrt(this.innerRadius * this.innerRadius - x * x) - (this.centerY - this.innerRadius);
            const groundY = 0;

            this.scaffolding.push({
                type: 'pole',
                x: x,
                bottomY: groundY,
                topY: Math.max(archHeight - 0.5, 0.5),
                width: 0.3
            });
        }

        const layerCount = Math.floor(this.rise / 2);
        for (let layer = 0; layer < layerCount; layer++) {
            const y = (layer + 1) * (this.rise / layerCount) - 1;
            this.scaffolding.push({
                type: 'beam',
                x1: -this.span / 2 + 0.5,
                x2: this.span / 2 - 0.5,
                y: y,
                width: 0.2
            });
        }

        this.scaffolding.push({
            type: 'platform',
            x1: -this.span / 2 - 1,
            x2: this.span / 2 + 1,
            y: this.rise - 0.3,
            width: 0.4
        });
    }

    getStoneWeight(index, density = 2500) {
        return density * this.stoneThickness * 2 * Math.PI * this.radius / this.stoneCount;
    }

    getTotalWeight(density = 2500) {
        return density * this.stoneThickness * this.span * Math.PI * (this.radius - this.stoneThickness / 2);
    }

    toJSON() {
        return {
            span: this.span,
            rise: this.rise,
            riseSpanRatio: this.riseSpanRatio,
            radius: this.radius,
            stoneCount: this.stoneCount,
            stoneThickness: this.stoneThickness,
            centerY: this.centerY,
            innerRadius: this.innerRadius,
            totalAngle: this.totalAngle,
            stoneAngle: this.stoneAngle
        };
    }

    loadJSON(data) {
        this.update({
            span: data.span,
            riseSpanRatio: data.riseSpanRatio,
            stoneCount: data.stoneCount,
            stoneThickness: data.stoneThickness
        });
    }
}

// ============================================================================
// 2. ThrustLine - 推力线分析与存储
// 负责：几何相关的推力计算、推力线坐标生成、内力存储
// 物理公式：H = W × L / (8 × f)  （三铰拱推力公式）
// ============================================================================
class ThrustLine {
    constructor(geometry) {
        this.geometry = geometry;
        this.idealLine = [];
        this.actualLine = [];
        this.stoneForces = [];
        this.horizontalThrust = 0;
        this.reactionForce = 0;
        this.deviation = 0;
        this.density = 2500;
    }

    updateGeometry(geometry) {
        this.geometry = geometry;
    }

    calculate(stones) {
        if (!stones || !stones.every(s => s.isPlaced)) {
            this.clear();
            return null;
        }

        const { span, rise, radius, stoneCount, stoneThickness } = this.geometry;
        const halfCount = Math.floor(stoneCount / 2);
        const totalWeight = this.geometry.getTotalWeight(this.density);

        this.horizontalThrust = totalWeight * span / (8 * rise);
        this.reactionForce = totalWeight / 2;

        this.idealLine = [];
        this.actualLine = [];
        this.stoneForces = [];

        for (let i = 0; i <= halfCount; i++) {
            const stone = stones[i];
            const stoneWeight = this.geometry.getStoneWeight(i, this.density);
            const heightFactor = (halfCount - i) / halfCount;

            const thrustX = this.horizontalThrust * 0.8 * (1 - heightFactor * 0.3) / halfCount * (halfCount - i);
            const thrustY = stoneWeight * (stoneCount - i) * 0.5;

            const stoneAngle = Math.abs(stone.angle + Math.PI / 2);
            const angleEffect = 1 + Math.sin(stoneAngle) * 0.5;

            const deviation = (thrustX / (thrustY + 1000)) * 0.5 * (1 / this.geometry.riseSpanRatio) * 0.3;
            const kernLimit = stoneThickness / 6;
            const idealY = stone.centroid.y;

            this.idealLine.push({
                x: stone.centroid.x,
                y: idealY,
                stoneId: i,
                stress: 0
            });

            const actualDeviation = Math.min(Math.max(deviation, -kernLimit), kernLimit) * 0.8;
            this.actualLine.push({
                x: stone.centroid.x + actualDeviation,
                y: idealY,
                stoneId: i,
                stress: (thrustX + thrustY) / (stoneThickness * 2) / 1000
            });

            const normalForce = Math.sqrt(thrustX * thrustX + thrustY * thrustY);
            stone.forces.normal = normalForce;
            stone.forces.friction = thrustX * 0.6;
            stone.forces.shear = thrustX * 0.4;
            stone.forces.compression = normalForce / (stoneThickness * 2) / 1000;

            this.stoneForces.push({
                stoneId: i,
                normal: normalForce,
                friction: stone.forces.friction,
                shear: stone.forces.shear,
                compression: stone.forces.compression,
                thrustX: thrustX,
                thrustY: thrustY,
                deviation: actualDeviation
            });
        }

        for (let i = halfCount + 1; i < stoneCount; i++) {
            const mirrorIndex = stoneCount - 1 - i;
            if (this.stoneForces[mirrorIndex]) {
                stones[i].forces = { ...this.stoneForces[mirrorIndex] };
            }
        }

        this.deviation = this.actualLine.reduce((sum, p, i) => {
            const dx = p.x - this.idealLine[i].x;
            return sum + Math.abs(dx);
        }, 0) / this.actualLine.length;

        return this.getResults();
    }

    clear() {
        this.idealLine = [];
        this.actualLine = [];
        this.stoneForces = [];
        this.horizontalThrust = 0;
        this.reactionForce = 0;
        this.deviation = 0;
    }

    getResults() {
        return {
            horizontalThrust: this.horizontalThrust / 1000,
            reactionForce: this.reactionForce / 1000,
            deviation: this.deviation,
            idealLine: this.idealLine,
            actualLine: this.actualLine,
            stoneForces: this.stoneForces
        };
    }

    getMaxCompression() {
        return Math.max(...this.stoneForces.map(f => f.compression), 0);
    }

    getMaxShear() {
        return Math.max(...this.stoneForces.map(f => f.shear / (this.geometry.stoneThickness * 2) / 1000), 0);
    }

    getMinFrictionFactor(frictionCoeff = 0.6) {
        let minFactor = Infinity;
        this.stoneForces.forEach((force, i) => {
            if (i > 0 && i < this.stoneForces.length - 1) {
                const ratio = (force.friction * frictionCoeff) / (force.shear + 1);
                minFactor = Math.min(minFactor, ratio);
            }
        });
        return Math.min(minFactor, 5);
    }

    getThrustAtStone(stoneId) {
        return this.stoneForces.find(f => f.stoneId === stoneId) || null;
    }

    toJSON() {
        return {
            ideal: this.idealLine.map(p => ({ ...p })),
            actual: this.actualLine.map(p => ({ ...p })),
            stoneForces: this.stoneForces.map(f => ({ ...f })),
            horizontalThrust: this.horizontalThrust,
            reactionForce: this.reactionForce,
            deviation: this.deviation,
            geometry: this.geometry.toJSON()
        };
    }

    loadJSON(data) {
        this.idealLine = data.ideal.map(p => ({ ...p }));
        this.actualLine = data.actual.map(p => ({ ...p }));
        this.stoneForces = data.stoneForces.map(f => ({ ...f }));
        this.horizontalThrust = data.horizontalThrust;
        this.reactionForce = data.reactionForce;
        this.deviation = data.deviation;
    }
}

// ============================================================================
// 3. MortarHardening - 砂浆硬化模型
// 负责：时间-强度关系、硬化不足系数、养护进度管理
// 模型：指数硬化曲线 progress = 1 - e^(-3×t/T)
// ============================================================================
class MortarHardening {
    constructor(params = {}) {
        this.requiredTime = params.requiredTime || 14;
        this.currentDay = params.currentDay || 0;
        this.progress = params.progress || 0;
        this.earlyRemovalDay = null;
        this.hardeningRate = 3;
    }

    update(day) {
        this.currentDay = Math.min(day, this.requiredTime);
        this.progress = Math.min(
            1 - Math.exp(-this.hardeningRate * this.currentDay / this.requiredTime),
            1
        );
        return this.progress;
    }

    updateByProgress(progress) {
        this.progress = Math.min(Math.max(progress, 0), 1);
        this.currentDay = -this.requiredTime / this.hardeningRate * Math.log(1 - this.progress + 0.001);
        return this.progress;
    }

    setEarlyRemoval(day) {
        this.earlyRemovalDay = day;
        this.update(day);
        return this.getHardeningDeficit();
    }

    getHardeningDeficit() {
        return 1 - this.progress;
    }

    isReadyForFormworkRemoval() {
        return this.progress >= 0.8;
    }

    getStrengthRatio() {
        return this.progress;
    }

    getAdditionalSettlementFactor(thrustEffect = 0) {
        return this.getHardeningDeficit() * 5 * (1 + thrustEffect);
    }

    reset() {
        this.currentDay = 0;
        this.progress = 0;
        this.earlyRemovalDay = null;
    }

    toJSON() {
        return {
            progress: this.progress,
            requiredTime: this.requiredTime,
            currentDay: this.currentDay,
            earlyRemovalDay: this.earlyRemovalDay,
            hardeningRate: this.hardeningRate
        };
    }

    loadJSON(data) {
        this.progress = data.progress;
        this.requiredTime = data.requiredTime;
        this.currentDay = data.currentDay;
        this.earlyRemovalDay = data.earlyRemovalDay;
        this.hardeningRate = data.hardeningRate || 3;
    }
}

// ============================================================================
// 4. SettlementCalculator - 沉降计算引擎
// 负责：基础沉降、硬化附加沉降、差异沉降计算
// ============================================================================
class SettlementCalculator {
    constructor(geometry) {
        this.geometry = geometry;
        this.baseSettlement = 0;
        this.hardeningSettlement = 0;
        this.totalSettlement = 0;
        this.stoneSettlements = [];
    }

    updateGeometry(geometry) {
        this.geometry = geometry;
    }

    calculate(params) {
        const {
            riseSpanRatio,
            stoneCount,
            horizontalThrust,
            hardeningDeficit,
            centerStoneRemoved = false
        } = params;

        const settlementBase = 0.5;
        const ratioEffect = Math.abs(riseSpanRatio - 0.25) * 8;
        const thrustEffect = (horizontalThrust / 100000) * 3;
        const countEffect = (21 - stoneCount) / 21 * 2;

        this.baseSettlement = settlementBase + ratioEffect + thrustEffect + countEffect;
        this.hardeningSettlement = hardeningDeficit * 5 * (1 + thrustEffect);
        this.totalSettlement = this.baseSettlement + this.hardeningSettlement;

        if (centerStoneRemoved) {
            this.totalSettlement *= 1.5;
        }

        this.calculateStoneSettlements();

        return this.getResults();
    }

    calculateStoneSettlements() {
        const halfCount = Math.floor(this.geometry.stoneCount / 2);
        this.stoneSettlements = [];

        for (let i = 0; i < this.geometry.stoneCount; i++) {
            const distFromCenter = Math.abs(i - halfCount) / halfCount;
            const base = this.baseSettlement * (1 - distFromCenter * 0.5);
            const additional = this.hardeningSettlement * (1 - distFromCenter * 0.3);

            this.stoneSettlements.push({
                stoneId: i,
                baseSettlement: base,
                additionalSettlement: additional,
                totalSettlement: base + additional
            });
        }
    }

    applyToStones(stones) {
        stones.forEach((stone, i) => {
            if (this.stoneSettlements[i]) {
                stone.settlement = this.stoneSettlements[i].baseSettlement / 100;
                stone.additionalSettlement = Math.max(
                    stone.additionalSettlement || 0,
                    this.stoneSettlements[i].additionalSettlement / 100
                );
            }
        });
    }

    getResults() {
        return {
            baseSettlement: this.baseSettlement,
            hardeningSettlement: this.hardeningSettlement,
            totalSettlement: this.totalSettlement,
            stoneSettlements: this.stoneSettlements
        };
    }

    getMaxSettlement() {
        return Math.max(...this.stoneSettlements.map(s => s.totalSettlement), 0);
    }

    getDifferentialSettlement() {
        if (this.stoneSettlements.length < 2) return 0;
        const max = this.getMaxSettlement();
        const min = Math.min(...this.stoneSettlements.map(s => s.totalSettlement));
        return max - min;
    }

    toJSON() {
        return {
            baseSettlement: this.baseSettlement,
            hardeningSettlement: this.hardeningSettlement,
            totalSettlement: this.totalSettlement,
            stoneSettlements: this.stoneSettlements.map(s => ({ ...s }))
        };
    }

    loadJSON(data) {
        this.baseSettlement = data.baseSettlement;
        this.hardeningSettlement = data.hardeningSettlement;
        this.totalSettlement = data.totalSettlement;
        this.stoneSettlements = data.stoneSettlements.map(s => ({ ...s }));
    }
}

// ============================================================================
// 5. StructuralAnalysis - 统一结构分析框架
// 负责：整合几何、推力线、硬化、沉降，计算稳定性评分
// ============================================================================
class StructuralAnalysis {
    constructor(geometry) {
        this.geometry = geometry;
        this.thrustLine = new ThrustLine(geometry);
        this.mortarHardening = new MortarHardening();
        this.settlement = new SettlementCalculator(geometry);

        this.results = {
            stabilityScore: 0,
            baseSettlement: 0,
            hardeningSettlement: 0,
            totalSettlement: 0,
            thrustLineDeviation: 0,
            frictionFactor: 0,
            maxCompressiveStress: 0,
            shearStress: 0,
            horizontalThrust: 0,
            reactionForce: 0
        };

        this.centerStoneRemoved = false;
    }

    updateGeometry(geometry) {
        this.geometry = geometry;
        this.thrustLine.updateGeometry(geometry);
        this.settlement.updateGeometry(geometry);
    }

    analyze(stones) {
        if (!stones.every(s => s.isPlaced) || this.centerStoneRemoved) {
            if (!stones.every(s => s.isPlaced)) {
                this.resetResults();
                return null;
            }
        }

        const thrustResults = this.thrustLine.calculate(stones);

        if (!thrustResults) {
            this.resetResults();
            return null;
        }

        const settlementResults = this.settlement.calculate({
            riseSpanRatio: this.geometry.riseSpanRatio,
            stoneCount: this.geometry.stoneCount,
            horizontalThrust: this.thrustLine.horizontalThrust,
            hardeningDeficit: this.mortarHardening.getHardeningDeficit(),
            centerStoneRemoved: this.centerStoneRemoved
        });

        this.settlement.applyToStones(stones);

        const frictionFactor = this.thrustLine.getMinFrictionFactor();
        const maxCompression = this.thrustLine.getMaxCompression();
        const maxShear = this.thrustLine.getMaxShear();

        this.results = {
            stabilityScore: this.calculateStabilityScore(thrustResults, settlementResults, frictionFactor, maxCompression),
            baseSettlement: settlementResults.baseSettlement,
            hardeningSettlement: settlementResults.hardeningSettlement,
            totalSettlement: settlementResults.totalSettlement,
            thrustLineDeviation: thrustResults.deviation,
            frictionFactor: frictionFactor,
            maxCompressiveStress: maxCompression,
            shearStress: maxShear,
            horizontalThrust: thrustResults.horizontalThrust,
            reactionForce: thrustResults.reactionForce
        };

        return this.results;
    }

    calculateStabilityScore(thrustResults, settlementResults, frictionFactor, maxCompression) {
        const { riseSpanRatio, stoneCount } = this.geometry;

        const ratioScore = 1 - Math.min(Math.abs(riseSpanRatio - 0.28) / 0.18, 1);
        const countScore = Math.min(stoneCount / 21, 1);
        const deviationPenalty = Math.min(thrustResults.deviation * 3, 1);
        const settlementPenalty = Math.min(settlementResults.totalSettlement / 8, 1);
        const hardeningPenalty = this.mortarHardening.getHardeningDeficit() * 0.5;
        const stressPenalty = Math.min(maxCompression / 15, 1) * 0.3;

        let stability = (ratioScore * 0.25 + countScore * 0.15 + (1 - deviationPenalty) * 0.25 +
                        (1 - settlementPenalty) * 0.2 + (1 - hardeningPenalty) * 0.1 + (1 - stressPenalty) * 0.05) * 100;

        stability = Math.max(0, Math.min(100, stability));

        if (this.centerStoneRemoved) {
            stability *= 0.2;
        }

        return stability;
    }

    setEarlyFormworkRemoval(days) {
        const deficit = this.mortarHardening.setEarlyRemoval(days);
        return deficit;
    }

    updateHardeningProgress(dayOrProgress, isDay = true) {
        if (isDay) {
            this.mortarHardening.update(dayOrProgress);
        } else {
            this.mortarHardening.updateByProgress(dayOrProgress);
        }
    }

    resetResults() {
        this.results = {
            stabilityScore: 0,
            baseSettlement: 0,
            hardeningSettlement: 0,
            totalSettlement: 0,
            thrustLineDeviation: 0,
            frictionFactor: 0,
            maxCompressiveStress: 0,
            shearStress: 0,
            horizontalThrust: 0,
            reactionForce: 0
        };
        this.thrustLine.clear();
    }

    reset() {
        this.resetResults();
        this.mortarHardening.reset();
        this.centerStoneRemoved = false;
    }

    getResults() {
        return {
            stabilityScore: this.results.stabilityScore,
            baseSettlement: this.results.baseSettlement,
            hardeningSettlement: this.results.hardeningSettlement,
            totalSettlement: this.results.totalSettlement,
            thrustLineDeviation: this.results.thrustLineDeviation,
            frictionFactor: this.results.frictionFactor,
            maxCompressiveStress: this.results.maxCompressiveStress,
            shearStress: this.results.shearStress,
            horizontalThrust: this.results.horizontalThrust,
            reactionForce: this.results.reactionForce,
            settlement: this.results.totalSettlement,
            settlementFromHardening: this.results.hardeningSettlement
        };
    }

    toJSON() {
        return {
            results: { ...this.results },
            thrustLine: this.thrustLine.toJSON(),
            mortarHardening: this.mortarHardening.toJSON(),
            settlement: this.settlement.toJSON(),
            centerStoneRemoved: this.centerStoneRemoved
        };
    }

    loadJSON(data) {
        if (data.results) {
            this.results = { ...data.results };
        }
        if (data.thrustLine) {
            this.thrustLine.loadJSON(data.thrustLine);
        }
        if (data.mortarHardening) {
            this.mortarHardening.loadJSON(data.mortarHardening);
        }
        if (data.settlement) {
            this.settlement.loadJSON(data.settlement);
        }
        this.centerStoneRemoved = data.centerStoneRemoved || false;
    }
}

// ============================================================================
// 导出框架（浏览器环境）
// ============================================================================
if (typeof window !== 'undefined') {
    window.BridgeMechanics = {
        BridgeGeometry,
        ThrustLine,
        MortarHardening,
        SettlementCalculator,
        StructuralAnalysis
    };
}

// ============================================================================
// 导出框架（Node.js环境）
// ============================================================================
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        BridgeGeometry,
        ThrustLine,
        MortarHardening,
        SettlementCalculator,
        StructuralAnalysis
    };
}
