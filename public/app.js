document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('bridgeCanvas');
    const simulator = new BridgeSimulator(canvas);
    
    const spanSlider = document.getElementById('span');
    const riseSpanRatioSlider = document.getElementById('riseSpanRatio');
    const stoneCountSlider = document.getElementById('stoneCount');
    
    const spanValue = document.getElementById('spanValue');
    const riseSpanRatioValue = document.getElementById('riseSpanRatioValue');
    const stoneCountValue = document.getElementById('stoneCountValue');
    
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const resetBtn = document.getElementById('resetBtn');
    const removeCenterBtn = document.getElementById('removeCenterBtn');
    const earlyRemovalBtn = document.getElementById('earlyRemovalBtn');
    const phaseDisplay = document.getElementById('phaseDisplay');
    
    const stabilityScoreEl = document.getElementById('stabilityScore');
    const settlementEl = document.getElementById('settlement');
    const hardeningSettlementEl = document.getElementById('hardeningSettlement');
    const horizontalThrustEl = document.getElementById('horizontalThrust');
    const compressiveStressEl = document.getElementById('compressiveStress');
    const shearStressEl = document.getElementById('shearStress');
    const thrustLineDeviationEl = document.getElementById('thrustLineDeviation');
    const frictionFactorEl = document.getElementById('frictionFactor');
    const mortarProgressEl = document.getElementById('mortarProgress');
    const statusIndicator = document.getElementById('statusIndicator');
    
    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');
    
    const saveBtn = document.getElementById('saveBtn');
    const loadBtn = document.getElementById('loadBtn');
    const designNameInput = document.getElementById('designName');
    const designList = document.getElementById('designList');
    const modal = document.getElementById('modal');
    const modalDesignList = document.getElementById('modalDesignList');
    
    const showIdealThrustLine = document.getElementById('showIdealThrustLine');
    const showActualThrustLine = document.getElementById('showActualThrustLine');
    const showForcePoints = document.getElementById('showForcePoints');
    const showStoneForces = document.getElementById('showStoneForces');
    
    const ancientBridgeList = document.getElementById('ancientBridgeList');
    const bridgeDetailSection = document.getElementById('bridgeDetailSection');
    const bridgeDetail = document.getElementById('bridgeDetail');
    const applyBridgeParams = document.getElementById('applyBridgeParams');
    
    let currentDesignId = null;
    let selectedAncientBridge = null;
    
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            document.getElementById(`tab-${tabId}`).classList.add('active');
        });
    });
    
    showIdealThrustLine.addEventListener('change', (e) => {
        simulator.showIdealThrustLine = e.target.checked;
        simulator.draw();
    });
    
    showActualThrustLine.addEventListener('change', (e) => {
        simulator.showActualThrustLine = e.target.checked;
        simulator.draw();
    });
    
    showForcePoints.addEventListener('change', (e) => {
        simulator.showForcePoints = e.target.checked;
        simulator.draw();
    });
    
    showStoneForces.addEventListener('change', (e) => {
        simulator.showStoneForces = e.target.checked;
        simulator.draw();
    });
    
    simulator.onProgressUpdate = (progress, phase) => {
        let displayProgress = progress;
        
        if (phase === 'mortar_curing') {
            displayProgress = 80 * progress + 80 * 0;
            const curingDay = (simulator.analysis.mortarHardening.currentDay || 0).toFixed(1);
            const curingProgress = (simulator.analysis.mortarHardening.progress * 100).toFixed(0);
            mortarProgressEl.textContent = curingProgress + '%';
            mortarProgressEl.className = 'value';
            if (simulator.analysis.mortarHardening.progress >= 0.8) {
                mortarProgressEl.classList.add('good');
            } else if (simulator.analysis.mortarHardening.progress >= 0.5) {
                mortarProgressEl.classList.add('warning');
            } else {
                mortarProgressEl.classList.add('danger');
            }
        } else if (phase === 'removing_scaffold') {
            displayProgress = 80 + progress * 10;
        }
        
        progressFill.style.width = Math.min(displayProgress, 100) + '%';
        progressText.textContent = Math.round(Math.min(displayProgress, 100)) + '%';
        
        const phaseNames = {
            'idle': '准备阶段',
            'scaffolding': '搭建脚手架',
            'placing_left': '砌筑左侧拱券',
            'placing_right': '砌筑右侧拱券',
            'keystone': '安放拱心石',
            'mortar_curing': '砂浆养护期',
            'removing_scaffold': '拆除脚手架',
            'complete': '建造完成'
        };
        phaseDisplay.textContent = phaseNames[phase] || phase;
        
        if (phase === 'complete') {
            updateAnalysisDisplay();
        }
    };
    
    function updateParams() {
        const span = parseFloat(spanSlider.value);
        const riseSpanRatio = parseFloat(riseSpanRatioSlider.value);
        const stoneCount = parseInt(stoneCountSlider.value);
        
        spanValue.textContent = span;
        riseSpanRatioValue.textContent = riseSpanRatio.toFixed(2);
        stoneCountValue.textContent = stoneCount;
        
        simulator.updateParams(span, riseSpanRatio, stoneCount);
        updateAnalysisDisplay();
    }
    
    function updateAnalysisDisplay() {
        const analysis = simulator.getAnalysisResults();
        
        stabilityScoreEl.textContent = analysis.stabilityScore.toFixed(1);
        settlementEl.textContent = analysis.totalSettlement.toFixed(2) + ' cm';
        hardeningSettlementEl.textContent = (analysis.hardeningSettlement || 0).toFixed(2) + ' cm';
        horizontalThrustEl.textContent = (analysis.horizontalThrust || 0).toFixed(1) + ' kN';
        compressiveStressEl.textContent = (analysis.maxCompressiveStress || 0).toFixed(2) + ' MPa';
        shearStressEl.textContent = (analysis.shearStress || 0).toFixed(3) + ' MPa';
        thrustLineDeviationEl.textContent = analysis.thrustLineDeviation < 0.1 ? '良好' : 
                                   analysis.thrustLineDeviation < 0.3 ? '一般' : '偏差较大';
        frictionFactorEl.textContent = analysis.frictionFactor.toFixed(2);
        
        if (simulator.analysis.mortarHardening && simulator.analysis.mortarHardening.progress > 0) {
            mortarProgressEl.textContent = (simulator.analysis.mortarHardening.progress * 100).toFixed(0) + '%';
            mortarProgressEl.className = 'value';
            if (simulator.analysis.mortarHardening.progress >= 0.8) {
                mortarProgressEl.classList.add('good');
            } else if (simulator.analysis.mortarHardening.progress >= 0.5) {
                mortarProgressEl.classList.add('warning');
            } else {
                mortarProgressEl.classList.add('danger');
            }
        }
        
        hardeningSettlementEl.className = 'value';
        if ((analysis.hardeningSettlement || 0) > 2) {
            hardeningSettlementEl.classList.add('danger');
        } else if ((analysis.hardeningSettlement || 0) > 0.5) {
            hardeningSettlementEl.classList.add('warning');
        } else {
            hardeningSettlementEl.classList.add('good');
        }
        
        compressiveStressEl.className = 'value';
        if ((analysis.maxCompressiveStress || 0) > 10) {
            compressiveStressEl.classList.add('danger');
        } else if ((analysis.maxCompressiveStress || 0) > 5) {
            compressiveStressEl.classList.add('warning');
        } else {
            compressiveStressEl.classList.add('good');
        }
        
        horizontalThrustEl.className = 'value';
        if ((analysis.horizontalThrust || 0) > 500) {
            horizontalThrustEl.classList.add('danger');
        } else if ((analysis.horizontalThrust || 0) > 200) {
            horizontalThrustEl.classList.add('warning');
        } else {
            horizontalThrustEl.classList.add('good');
        }
        
        stabilityScoreEl.className = 'value';
        if (analysis.stabilityScore >= 70) {
            stabilityScoreEl.classList.add('good');
        } else if (analysis.stabilityScore >= 40) {
            stabilityScoreEl.classList.add('warning');
        } else {
            stabilityScoreEl.classList.add('danger');
        }
        
        frictionFactorEl.className = 'value';
        if (analysis.frictionFactor >= 1.5) {
            frictionFactorEl.classList.add('good');
        } else if (analysis.frictionFactor >= 1.0) {
            frictionFactorEl.classList.add('warning');
        } else {
            frictionFactorEl.classList.add('danger');
        }
        
        statusIndicator.className = 'status-indicator';
        let statusText = '等待分析';
        if (analysis.stabilityScore > 0) {
            if (analysis.stabilityScore >= 70) {
                statusIndicator.classList.add('good');
                statusText = '结构稳定 ✓';
            } else if (analysis.stabilityScore >= 40) {
                statusIndicator.classList.add('warning');
                statusText = '需注意 ⚠';
            } else {
                statusIndicator.classList.add('danger');
                statusText = '结构危险 ✗';
            }
        }
        statusIndicator.querySelector('span').textContent = statusText;
    }
    
    spanSlider.addEventListener('input', updateParams);
    riseSpanRatioSlider.addEventListener('input', updateParams);
    stoneCountSlider.addEventListener('input', updateParams);
    
    startBtn.addEventListener('click', () => {
        simulator.startAnimation();
    });
    
    pauseBtn.addEventListener('click', () => {
        simulator.pauseAnimation();
        phaseDisplay.textContent = '已暂停';
    });
    
    resetBtn.addEventListener('click', () => {
        simulator.resetAnimation();
        progressFill.style.width = '0%';
        progressText.textContent = '0%';
        phaseDisplay.textContent = '准备阶段';
        updateAnalysisDisplay();
        simulator.draw();
    });
    
    removeCenterBtn.addEventListener('click', () => {
        simulator.removeCenterStone();
        phaseDisplay.textContent = '已拆除拱心石';
        updateAnalysisDisplay();
    });
    
    earlyRemovalBtn.addEventListener('click', () => {
        if (simulator.animationPhase === 'mortar_curing') {
            const days = prompt('请输入养护几天后拆模（1-14天，建议14天）：', '3');
            if (days) {
                const daysNum = parseFloat(days);
                if (daysNum >= 1 && daysNum <= 14) {
                    simulator.setEarlyFormworkRemoval(daysNum);
                } else {
                    alert('请输入1-14之间的数值');
                }
            }
        } else {
            alert('请等待建造进入砂浆养护阶段后再测试');
        }
    });
    
    async function saveDesign() {
        const name = designNameInput.value.trim();
        if (!name) {
            alert('请输入设计名称');
            return;
        }
        
        const snapshot = simulator.getSnapshot();
        const analysis = simulator.getAnalysisResults();
        
        const data = {
            name: name,
            span: simulator.geometry.span,
            rise: simulator.geometry.rise,
            riseSpanRatio: simulator.geometry.riseSpanRatio,
            stoneCount: simulator.geometry.stoneCount,
            stabilityScore: analysis.stabilityScore,
            settlement: analysis.totalSettlement
        };
        
        try {
            let response;
            if (currentDesignId) {
                response = await fetch(`/api/designs/${currentDesignId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            } else {
                response = await fetch('/api/designs', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            }
            
            const result = await response.json();
            if (result.id) {
                currentDesignId = result.id;
                
                await fetch('/api/snapshots/' + currentDesignId, { method: 'DELETE' });
                
                const snapshotData = {
                    designId: currentDesignId,
                    snapshotData: snapshot,
                    step: 0,
                    phase: simulator.animationPhase
                };
                
                await fetch('/api/snapshots', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(snapshotData)
                });
            }
            
            alert(result.message);
            loadDesigns();
        } catch (error) {
            console.error('保存失败:', error);
            alert('保存失败，请重试');
        }
    }
    
    async function loadDesigns() {
        try {
            const response = await fetch('/api/designs');
            const designs = await response.json();
            
            if (designs.length === 0) {
                designList.innerHTML = '<p class="empty-text">暂无保存的设计</p>';
                return;
            }
            
            designList.innerHTML = designs.map(d => `
                <div class="design-item" data-id="${d.id}">
                    <div class="name">${d.name}</div>
                    <div class="info">跨度:${d.span}m | 矢跨比:${d.riseSpanRatio.toFixed(2)} | ${new Date(d.createdAt).toLocaleDateString()}</div>
                </div>
            `).join('');
            
            designList.querySelectorAll('.design-item').forEach(item => {
                item.addEventListener('click', () => {
                    const id = parseInt(item.dataset.id);
                    loadDesign(id);
                });
            });
        } catch (error) {
            console.error('加载设计列表失败:', error);
        }
    }
    
    async function loadDesign(id) {
        try {
            const response = await fetch(`/api/designs/${id}`);
            const design = await response.json();
            
            const snapshotResponse = await fetch(`/api/snapshots/${id}`);
            const snapshots = await snapshotResponse.json();
            
            currentDesignId = id;
            designNameInput.value = design.name;
            
            spanSlider.value = design.span;
            riseSpanRatioSlider.value = design.riseSpanRatio;
            stoneCountSlider.value = design.stoneCount;
            
            updateParams();
            
            if (snapshots.length > 0) {
                simulator.loadSnapshot(snapshots[0].snapshotData);
                updateAnalysisDisplay();
            }
            
            alert('设计加载成功');
        } catch (error) {
            console.error('加载设计失败:', error);
            alert('加载失败，请重试');
        }
    }
    
    function openModal() {
        modal.classList.remove('hidden');
        loadModalDesigns();
    }
    
    function closeModal() {
        modal.classList.add('hidden');
    }
    
    async function loadModalDesigns() {
        try {
            const response = await fetch('/api/designs');
            const designs = await response.json();
            
            if (designs.length === 0) {
                modalDesignList.innerHTML = '<p class="empty-text">暂无保存的设计</p>';
                return;
            }
            
            modalDesignList.innerHTML = designs.map(d => `
                <div class="design-item" data-id="${d.id}">
                    <div class="name">${d.name}</div>
                    <div class="info">跨度:${d.span}m | 矢跨比:${d.riseSpanRatio.toFixed(2)} | 稳定性:${d.stabilityScore.toFixed(1)}</div>
                </div>
            `).join('');
            
            modalDesignList.querySelectorAll('.design-item').forEach(item => {
                item.addEventListener('click', () => {
                    const id = parseInt(item.dataset.id);
                    loadDesign(id);
                    closeModal();
                });
            });
        } catch (error) {
            console.error('加载设计列表失败:', error);
        }
    }
    
    async function loadAncientBridges() {
        try {
            const response = await fetch('/api/ancient-bridges');
            const bridges = await response.json();
            
            if (bridges.length === 0) {
                ancientBridgeList.innerHTML = '<p class="empty-text">暂无数据</p>';
                return;
            }
            
            ancientBridgeList.innerHTML = bridges.map(b => `
                <div class="ancient-bridge-item" data-id="${b.id}">
                    <span class="name">${b.name}</span>
                    <span class="dynasty">${b.dynasty}</span>
                </div>
            `).join('');
            
            ancientBridgeList.querySelectorAll('.ancient-bridge-item').forEach(item => {
                item.addEventListener('click', () => {
                    const id = parseInt(item.dataset.id);
                    showBridgeDetail(bridges.find(b => b.id === id));
                });
            });
        } catch (error) {
            console.error('加载古桥列表失败:', error);
            ancientBridgeList.innerHTML = '<p class="empty-text">加载失败</p>';
        }
    }
    
    function showBridgeDetail(bridge) {
        selectedAncientBridge = bridge;
        bridgeDetailSection.style.display = 'block';
        
        bridgeDetail.innerHTML = `
            <h4>🏛️ ${bridge.name}</h4>
            <p><strong>朝代:</strong> ${bridge.dynasty}（公元${bridge.year}年）</p>
            <p><strong>建造者:</strong> ${bridge.builder}</p>
            <p><strong>位置:</strong> ${bridge.location}</p>
            <p><strong>简介:</strong> ${bridge.description}</p>
            
            <h4>📐 结构参数</h4>
            <div class="param-grid">
                <div class="param-item">
                    <div class="param-label">跨度</div>
                    <div class="param-value">${bridge.span}m</div>
                </div>
                <div class="param-item">
                    <div class="param-label">矢高</div>
                    <div class="param-value">${bridge.rise}m</div>
                </div>
                <div class="param-item">
                    <div class="param-label">矢跨比</div>
                    <div class="param-value">${bridge.riseSpanRatio.toFixed(3)}</div>
                </div>
                <div class="param-item">
                    <div class="param-label">拱石数</div>
                    <div class="param-value">${bridge.stoneCount}块</div>
                </div>
                <div class="param-item">
                    <div class="param-label">拱型</div>
                    <div class="param-value">${bridge.archType}</div>
                </div>
                <div class="param-item">
                    <div class="param-label">材质</div>
                    <div class="param-value">${bridge.material}</div>
                </div>
            </div>
            
            <div class="fact">
                <strong>💡 趣闻:</strong> ${bridge.funFact}
            </div>
        `;
    }
    
    function applyAncientBridgeParams() {
        if (!selectedAncientBridge) return;
        
        const bridge = selectedAncientBridge;
        
        const span = Math.min(Math.max(bridge.span, 10), 40);
        const ratio = Math.min(Math.max(bridge.riseSpanRatio, 0.1), 0.5);
        const count = Math.min(Math.max(bridge.stoneCount, 9), 41);
        const oddCount = count % 2 === 0 ? count + 1 : count;
        
        spanSlider.value = span;
        riseSpanRatioSlider.value = ratio;
        stoneCountSlider.value = oddCount;
        
        updateParams();
        
        alert(`已应用 ${bridge.name} 的参数！\n\n跨度: ${span}m\n矢跨比: ${ratio.toFixed(3)}\n石块数: ${oddCount}`);
    }
    
    saveBtn.addEventListener('click', saveDesign);
    loadBtn.addEventListener('click', openModal);
    window.closeModal = closeModal;
    applyBridgeParams.addEventListener('click', applyAncientBridgeParams);
    
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });
    
    updateParams();
    loadDesigns();
    loadAncientBridges();
});
