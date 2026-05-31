// ============================================================================
// BridgeSimulator - 石拱桥建造模拟器
// 整合古桥力学框架 (BridgeMechanics)
// ============================================================================
class BridgeSimulator {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;

        this.scale = 25;
        this.originX = this.width / 2;
        this.originY = this.height - 100;

        this._initMechanicsFramework();

        this.animationPhase = 'idle';
        this.currentStoneIndex = 0;
        this.animationProgress = 0;
        this.isAnimating = false;
        this.isPaused = false;
        this.centerStoneRemoved = false;

        this.showIdealThrustLine = true;
        this.showActualThrustLine = true;
        this.showForcePoints = true;
        this.showStoneForces = false;

        this.onProgressUpdate = null;

        this.init();
    }

    _initMechanicsFramework() {
        const { BridgeGeometry, StructuralAnalysis } = window.BridgeMechanics;

        this.geometry = new BridgeGeometry({
            span: 20,
            riseSpanRatio: 0.3,
            stoneCount: 21,
            stoneThickness: 1.5,
            originY: this.originY,
            scale: this.scale
        });

        this.analysis = new StructuralAnalysis(this.geometry);

        this.stones = this.geometry.stones;
        this.scaffolding = this.geometry.scaffolding;
    }

    init() {
        this.draw();
    }

    updateParams(span, riseSpanRatio, stoneCount) {
        this.resetAnimation();

        this.geometry.update({
            span,
            riseSpanRatio,
            stoneCount
        });

        this.analysis.updateGeometry(this.geometry);

        this.stones = this.geometry.stones;
        this.scaffolding = this.geometry.scaffolding;

        this.analyzeStructure();
        this.draw();
    }

    analyzeStructure() {
        const results = this.analysis.analyze(this.stones);

        if (this.centerStoneRemoved) {
            this.analysis.centerStoneRemoved = true;
            return this.analysis.analyze(this.stones);
        }

        return results;
    }

    getStructureAnalysis() {
        return this.analysis.getResults();
    }

    getThrustLinePoints() {
        if (!this.analysis.thrustLine.idealLine.length) return null;
        return {
            ideal: this.analysis.thrustLine.idealLine,
            actual: this.analysis.thrustLine.actualLine,
            stoneForces: this.analysis.thrustLine.stoneForces
        };
    }

    getMortarHardening() {
        return this.analysis.mortarHardening.toJSON();
    }

    startAnimation() {
        if (this.isAnimating && !this.isPaused) return;

        if (this.isPaused) {
            this.isPaused = false;
            this.animate();
            return;
        }

        this.resetAnimation();
        this.animationPhase = 'scaffolding';
        this.isAnimating = true;
        this.animate();
    }

    pauseAnimation() {
        this.isPaused = true;
    }

    resetAnimation() {
        this.isAnimating = false;
        this.isPaused = false;
        this.animationPhase = 'idle';
        this.currentStoneIndex = 0;
        this.animationProgress = 0;
        this.centerStoneRemoved = false;

        this.analysis.reset();

        this.stones.forEach(s => {
            s.isPlaced = false;
            s.settlement = 0;
            s.additionalSettlement = 0;
        });

        this.analysis.centerStoneRemoved = false;
    }

    removeCenterStone() {
        if (!this.stones.every(s => s.isPlaced)) return;

        const centerIndex = Math.floor(this.stones.length / 2);
        this.stones[centerIndex].isPlaced = false;
        this.centerStoneRemoved = true;
        this.analysis.centerStoneRemoved = true;
        this.analyzeStructure();
        this.draw();
    }

    animate() {
        if (!this.isAnimating || this.isPaused) return;

        const speed = 0.02;

        switch (this.animationPhase) {
            case 'scaffolding':
                this.animationProgress += speed;
                if (this.animationProgress >= 1) {
                    this.animationProgress = 0;
                    this.animationPhase = 'placing_left';
                    this.currentStoneIndex = 0;
                }
                break;

            case 'placing_left':
                this.animationProgress += speed * 2;
                if (this.animationProgress >= 1) {
                    this.stones[this.currentStoneIndex].isPlaced = true;
                    this.animationProgress = 0;
                    this.currentStoneIndex++;

                    const halfCount = Math.floor(this.stones.length / 2);
                    if (this.currentStoneIndex >= halfCount) {
                        this.animationPhase = 'placing_right';
                        this.currentStoneIndex = this.stones.length - 1;
                    }
                }
                break;

            case 'placing_right':
                this.animationProgress += speed * 2;
                if (this.animationProgress >= 1) {
                    this.stones[this.currentStoneIndex].isPlaced = true;
                    this.animationProgress = 0;
                    this.currentStoneIndex--;

                    const halfCount = Math.floor(this.stones.length / 2);
                    if (this.currentStoneIndex <= halfCount) {
                        this.animationPhase = 'keystone';
                        this.currentStoneIndex = halfCount;
                    }
                }
                break;

            case 'keystone':
                this.animationProgress += speed * 1.5;
                if (this.animationProgress >= 1) {
                    this.stones[this.currentStoneIndex].isPlaced = true;
                    this.animationProgress = 0;
                    this.animationPhase = 'mortar_curing';
                }
                break;

            case 'mortar_curing':
                this.animationProgress += speed * 0.5;
                this.analysis.updateHardeningProgress(
                    this.animationProgress * this.analysis.mortarHardening.requiredTime,
                    true
                );

                if (this.animationProgress >= 1) {
                    this.animationProgress = 0;
                    this.animationPhase = 'removing_scaffold';
                }
                break;

            case 'removing_scaffold':
                this.animationProgress += speed;

                if (this.animationProgress >= 0.5 && this.analysis.mortarHardening.progress < 0.8) {
                    this._applyEarlyRemovalSettlement();
                }

                if (this.animationProgress >= 1) {
                    this.animationProgress = 0;
                    this.animationPhase = 'complete';
                    this.isAnimating = false;
                    this.analyzeStructure();
                }
                break;
        }

        this.draw();
        this.updateProgress();

        if (this.isAnimating) {
            requestAnimationFrame(() => this.animate());
        }
    }

    _applyEarlyRemovalSettlement() {
        const hardeningDeficit = 1 - this.analysis.mortarHardening.progress;
        const additionalSettlements = hardeningDeficit * 0.15 * this.animationProgress;

        this.stones.forEach((stone, i) => {
            const halfCount = Math.floor(this.stones.length / 2);
            const distFromCenter = Math.abs(i - halfCount) / halfCount;
            stone.additionalSettlement = additionalSettlements * (1 + (1 - distFromCenter) * 0.5);
        });
    }

    updateProgress() {
        let progress = 0;
        const placedCount = this.stones.filter(s => s.isPlaced).length;

        switch (this.animationPhase) {
            case 'scaffolding':
                progress = this.animationProgress * 10;
                break;
            case 'placing_left':
            case 'placing_right':
            case 'keystone':
                progress = 10 + (placedCount / this.stones.length) * 65;
                break;
            case 'mortar_curing':
                progress = 75 + this.animationProgress * 15;
                break;
            case 'removing_scaffold':
                progress = 90 + this.animationProgress * 10;
                break;
            case 'complete':
                progress = 100;
                break;
        }

        if (this.onProgressUpdate) {
            this.onProgressUpdate(progress, this.animationPhase);
        }
    }

    setEarlyFormworkRemoval(daysAfterCuring) {
        if (this.animationPhase !== 'mortar_curing') return false;

        this.analysis.setEarlyFormworkRemoval(daysAfterCuring);

        this.animationPhase = 'removing_scaffold';
        this.animationProgress = 0;

        if (!this.isAnimating) {
            this.isAnimating = true;
            this.animate();
        }

        return true;
    }

    draw() {
        this.ctx.clearRect(0, 0, this.width, this.height);

        this.drawBackground();
        this.drawGround();
        this.drawAbutments();

        if (this.animationPhase !== 'complete') {
            this.drawScaffolding();
        }

        this.drawStones();

        if (this.stones.every(s => s.isPlaced) && !this.centerStoneRemoved) {
            this.drawThrustLine();
        }

        this.drawHoistingAnimation();

        if (this.animationPhase === 'mortar_curing' || this.animationPhase === 'removing_scaffold') {
            this.drawCuringInfo();
        }

        if (this.animationPhase === 'complete' && this.analysis.mortarHardening.progress < 0.8) {
            this.drawHardeningWarning();
        }
    }

    drawBackground() {
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height * 0.6);
        gradient.addColorStop(0, '#87CEEB');
        gradient.addColorStop(1, '#E0F6FF');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height * 0.6);

        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        this.drawCloud(100, 80, 40);
        this.drawCloud(300, 50, 50);
        this.drawCloud(700, 100, 35);
        this.drawCloud(850, 60, 45);
    }

    drawCloud(x, y, size) {
        this.ctx.beginPath();
        this.ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
        this.ctx.arc(x + size * 0.4, y - size * 0.2, size * 0.4, 0, Math.PI * 2);
        this.ctx.arc(x + size * 0.8, y, size * 0.45, 0, Math.PI * 2);
        this.ctx.arc(x + size * 0.4, y + size * 0.1, size * 0.35, 0, Math.PI * 2);
        this.ctx.fill();
    }

    drawGround() {
        const groundY = this.originY;

        const groundGradient = this.ctx.createLinearGradient(0, groundY, 0, this.height);
        groundGradient.addColorStop(0, '#8B7355');
        groundGradient.addColorStop(1, '#6B5344');
        this.ctx.fillStyle = groundGradient;
        this.ctx.fillRect(0, groundY, this.width, this.height - groundY);

        this.ctx.fillStyle = '#7CB342';
        this.ctx.fillRect(0, groundY - 5, this.width, 8);
    }

    drawAbutments() {
        const abutmentWidth = 3 * this.scale;
        const abutmentHeight = 8 * this.scale;
        const rise = this.geometry.rise * this.scale;

        const leftX = this.originX - this.geometry.span / 2 * this.scale - abutmentWidth;
        const rightX = this.originX + this.geometry.span / 2 * this.scale;
        const topY = this.originY - rise;

        this.ctx.fillStyle = '#696969';
        this.ctx.fillRect(leftX, topY - abutmentHeight + rise, abutmentWidth, abutmentHeight);
        this.ctx.fillRect(rightX, topY - abutmentHeight + rise, abutmentWidth, abutmentHeight);

        this.ctx.strokeStyle = '#555';
        this.ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
            const y = topY - abutmentHeight + rise + i * (abutmentHeight / 8);
            this.ctx.beginPath();
            this.ctx.moveTo(leftX, y);
            this.ctx.lineTo(leftX + abutmentWidth, y);
            this.ctx.stroke();

            this.ctx.beginPath();
            this.ctx.moveTo(rightX, y);
            this.ctx.lineTo(rightX + abutmentWidth, y);
            this.ctx.stroke();
        }
    }

    drawScaffolding() {
        const scaffoldAlpha = this.animationPhase === 'scaffolding' 
            ? this.animationProgress 
            : (this.animationPhase === 'removing_scaffold' 
                ? 1 - this.animationProgress 
                : 1);

        this.ctx.strokeStyle = `rgba(139, 90, 43, ${scaffoldAlpha})`;
        this.ctx.fillStyle = `rgba(160, 110, 60, ${scaffoldAlpha})`;
        this.ctx.lineWidth = 2;

        this.scaffolding.forEach(elem => {
            if (elem.type === 'pole') {
                const x = this.originX + elem.x * this.scale;
                const bottomY = this.originY - elem.bottomY * this.scale;
                const topY = this.originY - elem.topY * this.scale;
                const width = elem.width * this.scale;

                this.ctx.fillRect(x - width / 2, topY, width, bottomY - topY);
            } else if (elem.type === 'beam' || elem.type === 'platform') {
                const x1 = this.originX + elem.x1 * this.scale;
                const x2 = this.originX + elem.x2 * this.scale;
                const y = this.originY - elem.y * this.scale;
                const width = elem.width * this.scale;

                this.ctx.fillRect(x1, y - width / 2, x2 - x1, width);
            }
        });

        this.ctx.strokeStyle = `rgba(200, 180, 150, ${scaffoldAlpha * 0.5})`;
        this.ctx.lineWidth = 1;
        this.scaffolding.filter(e => e.type === 'pole').forEach((pole, i) => {
            const x = this.originX + pole.x * this.scale;
            const topY = this.originY - pole.topY * this.scale;

            if (i > 0) {
                const prevPole = this.scaffolding.filter(e => e.type === 'pole')[i - 1];
                const prevX = this.originX + prevPole.x * this.scale;
                const prevTopY = this.originY - prevPole.topY * this.scale;

                this.ctx.beginPath();
                this.ctx.moveTo(prevX, prevTopY);
                this.ctx.lineTo(x, topY + 50);
                this.ctx.stroke();

                this.ctx.beginPath();
                this.ctx.moveTo(x, topY);
                this.ctx.lineTo(prevX, prevTopY + 50);
                this.ctx.stroke();
            }
        });
    }

    drawStones() {
        this.stones.forEach((stone, index) => {
            if (!stone.isPlaced) return;
            this.drawSingleStone(stone, 1);
        });
    }

    drawSingleStone(stone, alpha) {
        const ctx = this.ctx;
        const totalSettlement = (stone.settlement || 0) + (stone.additionalSettlement || 0);
        const settlementOffset = totalSettlement * this.scale;

        ctx.save();
        ctx.globalAlpha = alpha;

        ctx.beginPath();
        stone.points.forEach((point, i) => {
            const x = this.originX + point.x * this.scale;
            const y = this.originY - point.y * this.scale + settlementOffset;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.closePath();

        const gradient = ctx.createLinearGradient(
            this.originX + stone.points[0].x * this.scale,
            this.originY - stone.points[0].y * this.scale,
            this.originX + stone.points[2].x * this.scale,
            this.originY - stone.points[2].y * this.scale
        );

        if (stone.isKeyStone) {
            gradient.addColorStop(0, '#D4A574');
            gradient.addColorStop(0.5, '#C4956A');
            gradient.addColorStop(1, '#B8896A');
        } else {
            gradient.addColorStop(0, '#A0A0A0');
            gradient.addColorStop(0.5, '#909090');
            gradient.addColorStop(1, '#808080');
        }

        ctx.fillStyle = gradient;
        ctx.fill();

        ctx.strokeStyle = '#555';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
        ctx.lineWidth = 1;
        const centerX = stone.points.reduce((sum, p) => sum + p.x, 0) / 4;
        const centerY = stone.points.reduce((sum, p) => sum + p.y, 0) / 4;

        for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.arc(
                this.originX + (centerX + (Math.random() - 0.5) * 0.5) * this.scale,
                this.originY - (centerY + (Math.random() - 0.5) * 0.5) * this.scale + settlementOffset,
                Math.random() * 3 + 1,
                0, Math.PI * 2
            );
            ctx.stroke();
        }

        ctx.restore();
    }

    drawThrustLine() {
        const thrustLine = this.getThrustLinePoints();
        if (!thrustLine) return;

        const { ideal, actual, stoneForces } = thrustLine;

        if (this.showIdealThrustLine && ideal.length > 0) {
            this.ctx.strokeStyle = 'rgba(0, 150, 255, 0.7)';
            this.ctx.lineWidth = 3;
            this.ctx.setLineDash([8, 4]);

            this.ctx.beginPath();
            ideal.forEach((point, i) => {
                const x = this.originX + point.x * this.scale;
                const y = this.originY - point.y * this.scale;
                if (i === 0) this.ctx.moveTo(x, y);
                else this.ctx.lineTo(x, y);
            });
            this.ctx.stroke();

            this.ctx.setLineDash([]);
        }

        if (this.showActualThrustLine && actual.length > 0) {
            this.ctx.strokeStyle = 'rgba(255, 100, 100, 0.8)';
            this.ctx.lineWidth = 2;

            this.ctx.beginPath();
            actual.forEach((point, i) => {
                const x = this.originX + point.x * this.scale;
                const y = this.originY - point.y * this.scale;
                if (i === 0) this.ctx.moveTo(x, y);
                else this.ctx.lineTo(x, y);
            });
            this.ctx.stroke();
        }

        if (this.showForcePoints && actual.length > 0) {
            actual.forEach(point => {
                const x = this.originX + point.x * this.scale;
                const y = this.originY - point.y * this.scale;

                this.ctx.beginPath();
                this.ctx.arc(x, y, 5, 0, Math.PI * 2);
                this.ctx.fillStyle = 'rgba(255, 100, 100, 0.9)';
                this.ctx.fill();
                this.ctx.strokeStyle = 'white';
                this.ctx.lineWidth = 2;
                this.ctx.stroke();
            });
        }

        if (this.showStoneForces && stoneForces && stoneForces.length > 0) {
            this.ctx.font = 'bold 11px Microsoft YaHei';
            this.ctx.textAlign = 'center';

            stoneForces.forEach((force, i) => {
                if (i % 2 === 0) {
                    const stone = this.stones[force.stoneId];
                    if (stone && stone.isPlaced) {
                        const x = this.originX + stone.centroid.x * this.scale;
                        const y = this.originY - stone.centroid.y * this.scale - 25;

                        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
                        this.ctx.fillRect(x - 35, y - 18, 70, 32);

                        this.ctx.fillStyle = 'white';
                        this.ctx.fillText(`N: ${(force.normal / 1000).toFixed(0)}kN`, x, y - 5);
                        this.ctx.fillText(`σ: ${(force.compression).toFixed(1)}MPa`, x, y + 10);
                    }
                }
            });

            this.ctx.textAlign = 'left';
        }

        if ((this.showIdealThrustLine || this.showActualThrustLine) && actual.length > 0) {
            this.drawLegend();
        }
    }

    drawLegend() {
        const legendX = this.width - 150;
        const legendY = 20;
        const legendWidth = 130;
        const legendHeight = 70;

        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        this.ctx.fillRect(legendX, legendY, legendWidth, legendHeight);
        this.ctx.strokeStyle = '#ccc';
        this.ctx.lineWidth = 1;
        this.ctx.strokeRect(legendX, legendY, legendWidth, legendHeight);

        this.ctx.font = 'bold 12px Microsoft YaHei';
        this.ctx.fillStyle = '#333';
        this.ctx.fillText('推力线图例', legendX + 10, legendY + 20);

        this.ctx.font = '11px Microsoft YaHei';
        if (this.showIdealThrustLine) {
            this.ctx.strokeStyle = 'rgba(0, 150, 255, 0.7)';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([5, 3]);
            this.ctx.beginPath();
            this.ctx.moveTo(legendX + 10, legendY + 38);
            this.ctx.lineTo(legendX + 35, legendY + 38);
            this.ctx.stroke();
            this.ctx.setLineDash([]);

            this.ctx.fillStyle = '#333';
            this.ctx.fillText('理想推力线', legendX + 42, legendY + 42);
        }

        if (this.showActualThrustLine) {
            this.ctx.strokeStyle = 'rgba(255, 100, 100, 0.8)';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(legendX + 10, legendY + 58);
            this.ctx.lineTo(legendX + 35, legendY + 58);
            this.ctx.stroke();

            this.ctx.beginPath();
            this.ctx.arc(legendX + 22.5, legendY + 58, 3, 0, Math.PI * 2);
            this.ctx.fillStyle = 'rgba(255, 100, 100, 0.8)';
            this.ctx.fill();

            this.ctx.fillStyle = '#333';
            this.ctx.fillText('实际推力线', legendX + 42, legendY + 62);
        }
    }

    drawCuringInfo() {
        const ctx = this.ctx;
        const hardening = this.analysis.mortarHardening;
        const progress = hardening.progress;
        const days = hardening.currentDay;
        const requiredDays = hardening.requiredTime;

        const panelX = 20;
        const panelY = 20;
        const panelWidth = 220;
        const panelHeight = 120;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 2;
        ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);

        ctx.fillStyle = '#333';
        ctx.font = 'bold 14px Microsoft YaHei';
        ctx.fillText('🧱 砂浆养护状态', panelX + 15, panelY + 30);

        ctx.font = '13px Microsoft YaHei';
        ctx.fillStyle = '#555';
        ctx.fillText(`养护时间: ${days.toFixed(1)} / ${requiredDays} 天`, panelX + 15, panelY + 55);

        const barX = panelX + 15;
        const barY = panelY + 65;
        const barWidth = panelWidth - 30;
        const barHeight = 15;

        ctx.fillStyle = '#eee';
        ctx.fillRect(barX, barY, barWidth, barHeight);

        let barColor = '#e74c3c';
        if (progress >= 0.8) barColor = '#27ae60';
        else if (progress >= 0.5) barColor = '#f39c12';
        ctx.fillStyle = barColor;
        ctx.fillRect(barX, barY, barWidth * progress, barHeight);

        ctx.strokeStyle = '#888';
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barWidth, barHeight);

        ctx.fillStyle = progress >= 0.8 ? '#27ae60' : (progress >= 0.5 ? '#f39c12' : '#e74c3c');
        ctx.font = 'bold 13px Microsoft YaHei';
        ctx.fillText(`硬化进度: ${(progress * 100).toFixed(0)}%`, panelX + 15, panelY + 100);

        if (progress < 0.8 && this.animationPhase === 'removing_scaffold') {
            ctx.fillStyle = '#e74c3c';
            ctx.font = 'bold 12px Microsoft YaHei';
            ctx.fillText('⚠ 提前拆模！', panelX + 120, panelY + 100);
        }
    }

    drawHardeningWarning() {
        const ctx = this.ctx;
        const warningX = this.width / 2 - 150;
        const warningY = 20;

        ctx.fillStyle = 'rgba(231, 76, 60, 0.95)';
        ctx.fillRect(warningX, warningY, 300, 50);

        ctx.fillStyle = 'white';
        ctx.font = 'bold 14px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ 警告：砂浆未充分硬化，结构可能失稳！', this.width / 2, warningY + 32);
        ctx.textAlign = 'left';
    }

    drawHoistingAnimation() {
        let hoistingStone = null;
        let hoistProgress = 0;

        if (this.animationPhase === 'placing_left' && this.currentStoneIndex < this.stones.length) {
            hoistingStone = this.stones[this.currentStoneIndex];
            hoistProgress = this.animationProgress;
        } else if (this.animationPhase === 'placing_right' && this.currentStoneIndex >= 0) {
            hoistingStone = this.stones[this.currentStoneIndex];
            hoistProgress = this.animationProgress;
        } else if (this.animationPhase === 'keystone') {
            hoistingStone = this.stones[this.currentStoneIndex];
            hoistProgress = this.animationProgress;
        }

        if (!hoistingStone) return;

        const startX = this.originX + (Math.random() > 0.5 ? 200 : -200);
        const startY = this.originY - 300;
        const endX = this.originX + hoistingStone.centroid.x * this.scale;
        const endY = this.originY - hoistingStone.centroid.y * this.scale;

        const midY = Math.min(startY, endY) - 100;

        let currentX, currentY;
        if (hoistProgress < 0.3) {
            const t = hoistProgress / 0.3;
            currentX = startX;
            currentY = startY + (midY - startY) * t;
        } else if (hoistProgress < 0.7) {
            const t = (hoistProgress - 0.3) / 0.4;
            currentX = startX + (endX - startX) * t;
            currentY = midY;
        } else {
            const t = (hoistProgress - 0.7) / 0.3;
            currentX = endX;
            currentY = midY + (endY - midY) * t;
        }

        this.ctx.strokeStyle = '#8B4513';
        this.ctx.lineWidth = 3;

        this.ctx.beginPath();
        this.ctx.moveTo(currentX - 30, currentY - 150);
        this.ctx.lineTo(currentX - 30, currentY - 30);
        this.ctx.lineTo(currentX + 30, currentY - 30);
        this.ctx.lineTo(currentX + 30, currentY - 150);
        this.ctx.stroke();

        this.ctx.fillStyle = '#654321';
        this.ctx.fillRect(currentX - 35, currentY - 160, 70, 15);

        this.ctx.strokeStyle = '#4a4a4a';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(currentX - 15, currentY - 30);
        this.ctx.lineTo(currentX - 15, currentY);
        this.ctx.moveTo(currentX + 15, currentY - 30);
        this.ctx.lineTo(currentX + 15, currentY);
        this.ctx.stroke();

        this.ctx.save();
        this.ctx.translate(currentX - endX, currentY - endY);
        this.drawSingleStone(hoistingStone, 0.9);
        this.ctx.restore();
    }

    getAnalysisResults() {
        return this.analysis.getResults();
    }

    getSnapshot() {
        return {
            span: this.geometry.span,
            riseSpanRatio: this.geometry.riseSpanRatio,
            stoneCount: this.geometry.stoneCount,
            rise: this.geometry.rise,
            geometry: this.geometry.toJSON(),
            stones: this.stones.map(s => ({
                id: s.id,
                isPlaced: s.isPlaced,
                isKeyStone: s.isKeyStone,
                centroid: { ...s.centroid },
                points: s.points.map(p => ({ ...p })),
                angle: s.angle,
                settlement: s.settlement,
                additionalSettlement: s.additionalSettlement || 0,
                forces: { ...s.forces }
            })),
            thrustLine: this.analysis.thrustLine.toJSON(),
            structuralAnalysis: this.analysis.toJSON(),
            mortarHardening: this.analysis.mortarHardening.toJSON(),
            animationState: {
                phase: this.animationPhase,
                progress: this.animationProgress,
                currentStoneIndex: this.currentStoneIndex,
                isAnimating: this.isAnimating,
                centerStoneRemoved: this.centerStoneRemoved
            },
            timestamp: Date.now()
        };
    }

    loadSnapshot(snapshot) {
        this.geometry.loadJSON(snapshot.geometry);
        this.analysis.loadJSON(snapshot.structuralAnalysis);

        this.stones = this.geometry.stones;
        this.scaffolding = this.geometry.scaffolding;

        snapshot.stones.forEach((s, i) => {
            if (this.stones[i]) {
                this.stones[i].isPlaced = s.isPlaced;
                this.stones[i].settlement = s.settlement;
                this.stones[i].additionalSettlement = s.additionalSettlement || 0;
                this.stones[i].forces = { ...s.forces };
            }
        });

        if (snapshot.mortarHardening) {
            this.analysis.mortarHardening.loadJSON(snapshot.mortarHardening);
        }

        if (snapshot.animationState) {
            this.animationPhase = snapshot.animationState.phase;
            this.animationProgress = snapshot.animationState.progress;
            this.currentStoneIndex = snapshot.animationState.currentStoneIndex;
            this.centerStoneRemoved = snapshot.animationState.centerStoneRemoved;
            this.analysis.centerStoneRemoved = snapshot.animationState.centerStoneRemoved;
        }

        this.draw();
    }
}
