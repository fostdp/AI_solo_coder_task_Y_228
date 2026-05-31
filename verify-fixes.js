const fs = require('fs');
const path = require('path');
const { BridgeGeometry, ThrustLine, MortarHardening, SettlementCalculator, StructuralAnalysis } = require('./public/bridge-mechanics.js');

console.log('\n' + '='.repeat(70));
console.log('🏛️  古代石拱桥建造模拟 - Bug修复详细验证（重构后）');
console.log('='.repeat(70) + '\n');

const testResults = {
    total: 0,
    passed: 0,
    failed: 0,
    failures: []
};

function assert(condition, testName, detail = '') {
    testResults.total++;
    if (condition) {
        testResults.passed++;
        console.log(`  ✅ ${testName}`);
    } else {
        testResults.failed++;
        testResults.failures.push({ test: testName, detail });
        console.log(`  ❌ ${testName}`);
        if (detail) console.log(`     详情: ${detail}`);
    }
    return condition;
}

function assertApproxEqual(actual, expected, tolerance, testName) {
    const condition = Math.abs(actual - expected) < tolerance;
    return assert(condition, testName, 
        `实际值: ${actual.toFixed(4)}, 期望值: ${expected.toFixed(4)}, 容差: ${tolerance}`);
}

// ============================================================================
// Bug 1 验证: 矢跨比降低时支座推力增加
// ============================================================================
async function verifyBug1() {
    console.log('\n' + '─'.repeat(70));
    console.log('🔍 Bug 1 验证: 矢跨比降低时支座推力增加');
    console.log('   验证: 矢跨比 f/L 从 1/4 (0.25) 降至 1/8 (0.125) 时，');
    console.log('         水平推力 H 应该增加（理论值：增加约1倍以上）');
    console.log('─'.repeat(70) + '\n');

    const mechanicsCode = fs.readFileSync(path.join(__dirname, 'public', 'bridge-mechanics.js'), 'utf8');

    const hasThrustFormula = mechanicsCode.includes('horizontalThrust = totalWeight * span / (8 * rise)');
    assert(hasThrustFormula,
        'ThrustLine类中存在正确的推力公式 H = W×L/(8×f)',
        '推力公式位于 bridge-mechanics.js 的 ThrustLine.calculate()');

    const hasInverseRelation = mechanicsCode.includes('/ (8 * rise)');
    assert(hasInverseRelation,
        '推力与矢高成反比关系 (1/rise)',
        '公式中体现 1/rise 的反比关系');

    const geoQuarter = new BridgeGeometry({ span: 20, riseSpanRatio: 0.25, stoneCount: 21 });
    const geoEighth = new BridgeGeometry({ span: 20, riseSpanRatio: 0.125, stoneCount: 21 });
    geoQuarter.stones.forEach(s => s.isPlaced = true);
    geoEighth.stones.forEach(s => s.isPlaced = true);

    const thrustQuarter = new ThrustLine(geoQuarter);
    const thrustEighth = new ThrustLine(geoEighth);
    const resultQuarter = thrustQuarter.calculate(geoQuarter.stones);
    const resultEighth = thrustEighth.calculate(geoEighth.stones);

    const thrustAtQuarter = resultQuarter.horizontalThrust * 1000;
    const thrustAtEighth = resultEighth.horizontalThrust * 1000;
    const ratio = thrustAtEighth / thrustAtQuarter;

    console.log('  📊 推力计算:');
    console.log('     ┌──────────────┬──────────────┬──────────────┐');
    console.log('     │  矢跨比      │  水平推力    │  矢高 (f)    │');
    console.log('     ├──────────────┼──────────────┼──────────────┤');
    console.log(`     │   1/4 (0.25)  │   ${(thrustAtQuarter/1000).toFixed(1)} kN   │   ${geoQuarter.rise.toFixed(1)} m    │`);
    console.log(`     │   1/8 (0.125) │   ${(thrustAtEighth/1000).toFixed(1)} kN   │   ${geoEighth.rise.toFixed(1)} m    │`);
    console.log('     └──────────────┴──────────────┴──────────────┘');
    console.log(`     推力比值 (1/8 ÷ 1/4): ${ratio.toFixed(2)}x`);
    console.log(`     矢高比值 (1/8 ÷ 1/4): ${(geoEighth.rise / geoQuarter.rise).toFixed(2)}x`);

    console.log('');

    assert(thrustAtEighth > thrustAtQuarter,
        '矢跨比从1/4降至1/8时，水平推力增大',
        `1/4: ${thrustAtQuarter.toFixed(0)}N, 1/8: ${thrustAtEighth.toFixed(0)}N`);

    assert(ratio > 2.0,
        '推力增加超过2倍（考虑半径增大导致重量增加）',
        `实际增加 ${ratio.toFixed(2)}x，理论最小值 2x（重量不变时）`);

    const usesRise = mechanicsCode.includes('this.rise = this.span * this.riseSpanRatio');
    assert(usesRise,
        '使用矢高 rise = span × riseSpanRatio 参与计算',
        '在 BridgeGeometry.recalculate() 中正确计算');

    const usesSpanInThrust = mechanicsCode.includes('span / (8 * rise)');
    assert(usesSpanInThrust,
        '跨度 span 参与推力计算',
        '推力公式中包含 span 参数');

    const inverseToRatio = mechanicsCode.includes('1 / this.geometry.riseSpanRatio');
    assert(inverseToRatio || hasInverseRelation,
        '推力与矢跨比成反比的物理关系正确',
        '矢跨比降低 → 推力增大');

    const hasDeviation = mechanicsCode.includes('deviation = (thrustX / (thrustY + 1000))');
    assert(hasDeviation,
        '计算推力线偏离时考虑了推力比',
        'ThrustLine.calculate() 中计算偏差');

    const hasKernLimit = mechanicsCode.includes('kernLimit = stoneThickness / 6');
    assert(hasKernLimit,
        '应用核心限制（kern limit）确保推力在截面1/3范围内',
        'kernLimit = 厚度/6，符合材料力学核心原则');

    const hasGeometryInThrust = mechanicsCode.includes('geometry: this.geometry.toJSON()');
    assert(hasGeometryInThrust,
        '推力线数据包含几何参数（几何相关存储）',
        'ThrustLine.toJSON() 包含 geometry 字段');
}

// ============================================================================
// Bug 2 验证: 砂浆硬化时间增加时变形减小
// ============================================================================
async function verifyBug2() {
    console.log('\n\n' + '─'.repeat(70));
    console.log('🔍 Bug 2 验证: 砂浆硬化时间增加时变形减小');
    console.log('   验证: 硬化时间从 1天 增至 7天 时，');
    console.log('         硬化附加沉降/变形应该减小');
    console.log('─'.repeat(70) + '\n');

    const mechanicsCode = fs.readFileSync(path.join(__dirname, 'public', 'bridge-mechanics.js'), 'utf8');
    const simulatorCode = fs.readFileSync(path.join(__dirname, 'public', 'bridge-simulator.js'), 'utf8');

    const hasMortarClass = mechanicsCode.includes('class MortarHardening');
    assert(hasMortarClass,
        '存在独立的 MortarHardening 砂浆硬化模型类',
        '在 bridge-mechanics.js 中定义');

    const hasCuringPhase = simulatorCode.includes("case 'mortar_curing'");
    assert(hasCuringPhase,
        '存在砂浆养护期动画阶段',
        'BridgeSimulator.animate() 中包含 mortar_curing 阶段');

    const hasProgressUpdate = mechanicsCode.includes('progress = Math.min(');
    assert(hasProgressUpdate,
        '硬化进度采用渐进式发展',
        'MortarHardening.update() 中计算进度');

    const hasExponential = mechanicsCode.match(/1 - Math\.exp\(-this\.hardeningRate \* this\.currentDay \/ this\.requiredTime\)/);
    assert(hasExponential !== null,
        '采用指数硬化曲线（符合实际水泥硬化规律）',
        'progress = 1 - e^(-k×t/T)');
    assert(mechanicsCode.includes('hardeningRate = 3'),
        '硬化速率默认为3（实现2周达到95%强度）',
        'MortarHardening构造函数中设置 k=3');

    const hardening = new MortarHardening({ requiredTime: 14 });
    const day1Progress = hardening.update(1);
    const day1Deficit = 1 - day1Progress;
    const day1Settlement = day1Deficit * 5;

    hardening.reset();
    const day7Progress = hardening.update(7);
    const day7Deficit = 1 - day7Progress;
    const day7Settlement = day7Deficit * 5;

    console.log('  📊 硬化模型计算:');
    console.log('     ┌─────────┬──────────────┬──────────────┬──────────────┐');
    console.log('     │  天数   │  硬化进度    │  硬化不足    │  附加沉降    │');
    console.log('     ├─────────┼──────────────┼──────────────┼──────────────┤');
    console.log(`     │   1天    │   ${(day1Progress*100).toFixed(1)}%     │   ${(day1Deficit*100).toFixed(1)}%     │   ${day1Settlement.toFixed(2)} cm    │`);
    console.log(`     │   7天    │   ${(day7Progress*100).toFixed(1)}%     │   ${(day7Deficit*100).toFixed(1)}%     │   ${day7Settlement.toFixed(2)} cm    │`);
    console.log('     └─────────┴──────────────┴──────────────┴──────────────┘');
    console.log(`     7天/1天 进度比: ${(day7Progress/day1Progress).toFixed(1)}x`);
    console.log(`     1天/7天 沉降比: ${(day1Settlement/day7Settlement).toFixed(1)}x`);

    console.log('');

    assert(day7Progress > day1Progress,
        '7天硬化进度 > 1天硬化进度',
        `7天(${day7Progress.toFixed(2)}) > 1天(${day1Progress.toFixed(2)})`);

    assert(day7Settlement < day1Settlement,
        '7天附加沉降 < 1天附加沉降',
        `7天沉降(${day7Settlement.toFixed(2)}cm) < 1天沉降(${day1Settlement.toFixed(2)}cm)`);

    const settlementCalc = new SettlementCalculator(new BridgeGeometry());
    const result1 = settlementCalc.calculate({
        riseSpanRatio: 0.25, stoneCount: 21, horizontalThrust: 50000,
        hardeningDeficit: day1Deficit, centerStoneRemoved: false
    });
    const result7 = settlementCalc.calculate({
        riseSpanRatio: 0.25, stoneCount: 21, horizontalThrust: 50000,
        hardeningDeficit: day7Deficit, centerStoneRemoved: false
    });

    assert(result1.hardeningSettlement > result7.hardeningSettlement,
        'SettlementCalculator正确计算：硬化不足越大，沉降越大',
        `1天沉降影响: ${result1.hardeningSettlement.toFixed(2)}cm, 7天: ${result7.hardeningSettlement.toFixed(2)}cm`);

    const hasAdditionalSettlement = mechanicsCode.includes('additionalSettlement');
    assert(hasAdditionalSettlement,
        '存在附加沉降字段 additionalSettlement',
        '石块对象和沉降计算中包含此字段');

    const hasHardeningDeficit = mechanicsCode.includes('hardeningDeficit');
    assert(hasHardeningDeficit,
        '使用硬化不足系数计算附加沉降',
        'hardeningDeficit = 1 - progress');

    const structural = new StructuralAnalysis(new BridgeGeometry({ span: 20, riseSpanRatio: 0.25, stoneCount: 21 }));
    structural.geometry.stones.forEach(s => s.isPlaced = true);
    structural.mortarHardening.update(1);
    const resultDay1 = structural.analyze(structural.geometry.stones);

    structural.mortarHardening.reset();
    structural.mortarHardening.update(7);
    const resultDay7 = structural.analyze(structural.geometry.stones);

    assert(resultDay1.hardeningSettlement > resultDay7.hardeningSettlement,
        'StructuralAnalysis正确输出硬化相关沉降指标',
        `1天: ${resultDay1.hardeningSettlement.toFixed(2)}cm, 7天: ${resultDay7.hardeningSettlement.toFixed(2)}cm`);

    const hasEarlyRemoval = mechanicsCode.includes('setEarlyFormworkRemoval') || simulatorCode.includes('setEarlyFormworkRemoval');
    assert(hasEarlyRemoval,
        '存在提前拆模方法 setEarlyFormworkRemoval',
        'MortarHardening 和 BridgeSimulator 均有实现');

    const hasCuringInfo = simulatorCode.includes('drawCuringInfo');
    assert(hasCuringInfo,
        '存在养护信息绘制 drawCuringInfo',
        'BridgeSimulator 中实现');

    const hasWarning = simulatorCode.includes('drawHardeningWarning');
    assert(hasWarning,
        '存在硬化不足警告 drawHardeningWarning',
        'BridgeSimulator 中实现');

    const appCode = fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8');
    const hasEarlyBtn = appCode.includes('earlyRemovalBtn');
    assert(hasEarlyBtn,
        'UI存在提前拆模按钮',
        'app.js 中包含交互逻辑');

    const htmlCode = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    const hasDisplay = htmlCode.includes('硬化附加沉降') && htmlCode.includes('砂浆硬化进度');
    assert(hasDisplay,
        'HTML界面显示硬化相关指标',
        'index.html 中包含显示字段');
}

// ============================================================================
// Bug 3 验证: 结构快照包含完整推力线数值
// ============================================================================
async function verifyBug3() {
    console.log('\n\n' + '─'.repeat(70));
    console.log('🔍 Bug 3 验证: 结构快照包含完整推力线数值');
    console.log('   验证: 快照返回数据包含完整力学数据，');
    console.log('         可提取推力线、应力分布等教学数据');
    console.log('─'.repeat(70) + '\n');

    const mechanicsCode = fs.readFileSync(path.join(__dirname, 'public', 'bridge-mechanics.js'), 'utf8');
    const simulatorCode = fs.readFileSync(path.join(__dirname, 'public', 'bridge-simulator.js'), 'utf8');

    const hasGetSnapshot = simulatorCode.includes('getSnapshot()');
    assert(hasGetSnapshot,
        'BridgeSimulator 存在 getSnapshot() 方法',
        '返回完整的结构状态数据');

    // 创建完整的测试用例
    const geo = new BridgeGeometry({ span: 20, riseSpanRatio: 0.25, stoneCount: 21 });
    const analysis = new StructuralAnalysis(geo);
    geo.stones.forEach(s => s.isPlaced = true);
    analysis.analyze(geo.stones);

    // 验证ThrustLine的JSON输出
    const thrustJSON = analysis.thrustLine.toJSON();

    const requiredThrustFields = [
        { field: 'ideal', desc: '理想推力线坐标数组' },
        { field: 'actual', desc: '实际推力线坐标数组' },
        { field: 'stoneForces', desc: '每块石头内力数组' },
        { field: 'horizontalThrust', desc: '总水平推力' },
        { field: 'deviation', desc: '推力线偏差' },
        { field: 'geometry', desc: '几何参数' }
    ];

    console.log('  📋 ThrustLine JSON 字段检查:');
    requiredThrustFields.forEach(({ field, desc }) => {
        assert(thrustJSON[field] !== undefined,
            `thrustLine.toJSON() 包含 ${field} (${desc})`,
            `缺少 ${field} 字段`);
    });

    // 验证推力线点包含完整数据
    if (thrustJSON.ideal && thrustJSON.ideal.length > 0) {
        const point = thrustJSON.ideal[0];
        ['x', 'y', 'stoneId'].forEach(attr => {
            assert(point[attr] !== undefined,
                `推力线点包含 ${attr} 属性`,
                `ideal[0].${attr} 不存在`);
        });
    }

    // 验证StoneForces包含完整数据
    if (thrustJSON.stoneForces && thrustJSON.stoneForces.length > 0) {
        const force = thrustJSON.stoneForces[0];
        ['stoneId', 'normal', 'friction', 'shear', 'compression', 'thrustX', 'thrustY'].forEach(attr => {
            assert(force[attr] !== undefined,
                `stoneForces 包含 ${attr} 属性`,
                `stoneForces[0].${attr} 不存在`);
        });
    }

    // 验证StructuralAnalysis的JSON输出
    const analysisJSON = analysis.toJSON();

    const requiredAnalysisFields = [
        { field: 'results', desc: '结构分析结果' },
        { field: 'thrustLine', desc: '推力线数据' },
        { field: 'mortarHardening', desc: '砂浆硬化状态' },
        { field: 'settlement', desc: '沉降计算结果' }
    ];

    console.log('\n  📋 StructuralAnalysis JSON 字段检查:');
    requiredAnalysisFields.forEach(({ field, desc }) => {
        assert(analysisJSON[field] !== undefined,
            `analysis.toJSON() 包含 ${field} (${desc})`,
            `缺少 ${field} 字段`);
    });

    // 验证results包含所有关键指标
    if (analysisJSON.results) {
        const resultFields = [
            'stabilityScore', 'totalSettlement', 'hardeningSettlement',
            'horizontalThrust', 'maxCompressiveStress', 'shearStress',
            'thrustLineDeviation', 'frictionFactor'
        ];
        resultFields.forEach(field => {
            assert(analysisJSON.results[field] !== undefined,
                `results 包含 ${field}`,
                `缺少 ${field} 指标`);
        });
    }

    // 验证BridgeSimulator的getSnapshot
    console.log('\n  📋 BridgeSimulator.getSnapshot() 结构检查:');

    const snapshotPatterns = [
        { pattern: 'geometry: this.geometry.toJSON()', desc: '完整几何参数' },
        { pattern: 'thrustLine: this.analysis.thrustLine.toJSON()', desc: '完整推力线数据' },
        { pattern: 'structuralAnalysis: this.analysis.toJSON()', desc: '完整结构分析' },
        { pattern: 'mortarHardening: this.analysis.mortarHardening.toJSON()', desc: '砂浆硬化状态' }
    ];

    snapshotPatterns.forEach(({ pattern, desc }) => {
        const exists = simulatorCode.includes(pattern);
        assert(exists,
            `getSnapshot() 包含 ${desc}`,
            `缺少: ${pattern}`);
    });

    // 验证loadSnapshot能恢复数据
    const hasLoadSnapshot = simulatorCode.includes('loadSnapshot(snapshot)');
    assert(hasLoadSnapshot,
        '存在 loadSnapshot() 恢复方法',
        '可从快照恢复完整状态');

    const loadRestoresThrust = simulatorCode.includes('this.analysis.loadJSON(snapshot.structuralAnalysis)');
    assert(loadRestoresThrust,
        'loadSnapshot 恢复完整结构分析数据（含推力线）',
        '调用 analysis.loadJSON() 恢复所有力学状态');

    // 验证后端API
    console.log('\n  🌐 后端API数据验证:');
    
    const serverPath = path.join(__dirname, 'server.js');
    const serverCode = fs.readFileSync(serverPath, 'utf8');
    
    const hasSnapshotEndpoint = serverCode.includes('/api/snapshots');
    assert(hasSnapshotEndpoint,
        '后端存在 /api/snapshots 接口',
        '支持快照的保存和读取');

    const hasSnapshotDataField = serverCode.includes('snapshotData');
    assert(hasSnapshotDataField,
        '数据库表包含 snapshotData 字段',
        '存储完整的JSON结构数据');

    const storesJson = serverCode.includes('JSON.stringify(snapshotData)');
    assert(storesJson,
        '快照数据以 JSON 格式存储（非图像）',
        '可提取完整力学数据用于教学');

    const returnsParsedJson = serverCode.includes('snapshotData: JSON.parse');
    assert(returnsParsedJson,
        'API返回时解析 JSON（可直接使用）',
        '前端可直接访问数据结构');

    // 输出完整的数据结构示例
    console.log('\n  📊 完整快照数据结构:');
    console.log('     {');
    console.log('       geometry: { span, rise, riseSpanRatio, radius, stoneCount, ... },');
    console.log('       stones: [{ id, centroid, points, settlement, forces: {normal, friction, shear, compression} }],');
    console.log('       thrustLine: {');
    console.log('         ideal: [{ x, y, stoneId, stress }],');
    console.log('         actual: [{ x, y, stoneId, stress }],');
    console.log('         stoneForces: [{ stoneId, normal, friction, shear, compression, thrustX, thrustY }],');
    console.log('         geometry: { ... }  // 几何关联数据');
    console.log('       },');
    console.log('       structuralAnalysis: {');
    console.log('         results: { stabilityScore, totalSettlement, hardeningSettlement,');
    console.log('                   horizontalThrust, maxCompressiveStress, shearStress, ... },');
    console.log('         thrustLine: { ... },');
    console.log('         mortarHardening: { progress, requiredTime, currentDay, ... },');
    console.log('         settlement: { baseSettlement, hardeningSettlement, stoneSettlements: [...] }');
    console.log('       },');
    console.log('       mortarHardening: { progress, requiredTime, currentDay, ... },');
    console.log('       animationState: { phase, progress, ... }');
    console.log('     }');
}

// ============================================================================
// 打印总结
// ============================================================================
async function printSummary() {
    console.log('\n\n' + '='.repeat(70));
    console.log('📊 测试总结报告（重构后框架）');
    console.log('='.repeat(70));
    
    console.log(`\n  总测试数: ${testResults.total}`);
    console.log(`  ✅ 通过: ${testResults.passed}`);
    console.log(`  ❌ 失败: ${testResults.failed}`);
    console.log(`  通过率: ${((testResults.passed / testResults.total) * 100).toFixed(1)}%`);

    if (testResults.failures.length > 0) {
        console.log('\n' + '─'.repeat(70));
        console.log('❌ 失败用例明细:');
        console.log('─'.repeat(70));
        
        testResults.failures.forEach((failure, i) => {
            console.log(`\n  ${i + 1}. ${failure.test}`);
            if (failure.detail) {
                console.log(`     ${failure.detail}`);
            }
        });
    }

    console.log('\n' + '='.repeat(70));
    
    if (testResults.failed === 0) {
        console.log('\n🎉 所有测试通过！重构后框架验证完成。');
        console.log('\n📝 重构架构说明:');
        console.log('');
        console.log('  🏗️  统一古桥力学框架 (bridge-mechanics.js):');
        console.log('  ┌─────────────────────────────────────────────────────────────┐');
        console.log('  │  BridgeGeometry                                             │');
        console.log('  │  ├── span, riseSpanRatio, stoneCount 几何参数                │');
        console.log('  │  ├── stones[] 石块数据（形心、顶点、内力）                  │');
        console.log('  │  └── toJSON()/loadJSON() 序列化支持                        │');
        console.log('  └─────────────────────────────────────────────────────────────┘');
        console.log('  ┌─────────────────────────────────────────────────────────────┐');
        console.log('  │  ThrustLine                                                 │');
        console.log('  │  ├── 公式: H = W×L/(8×f) （几何相关，反比关系）             │');
        console.log('  │  ├── ideal[] 理想推力线坐标（含x,y,stoneId,stress）         │');
        console.log('  │  ├── actual[] 实际推力线坐标                                │');
        console.log('  │  ├── stoneForces[] 每块石内力（含deviation偏差）             │');
        console.log('  │  └── toJSON() 包含 geometry 几何关联数据                     │');
        console.log('  └─────────────────────────────────────────────────────────────┘');
        console.log('  ┌─────────────────────────────────────────────────────────────┐');
        console.log('  │  MortarHardening                                            │');
        console.log('  │  ├── 指数曲线: progress = 1 - e^(-3×t/14)                   │');
        console.log('  │  ├── setEarlyRemoval(day) 提前拆模模拟                       │');
        console.log('  │  └── getHardeningDeficit() 计算硬化不足                      │');
        console.log('  └─────────────────────────────────────────────────────────────┘');
        console.log('  ┌─────────────────────────────────────────────────────────────┐');
        console.log('  │  SettlementCalculator                                       │');
        console.log('  │  ├── baseSettlement 基础沉降                                │');
        console.log('  │  ├── hardeningSettlement 硬化附加沉降                       │');
        console.log('  │  └── stoneSettlements[] 每块石沉降分布                       │');
        console.log('  └─────────────────────────────────────────────────────────────┘');
        console.log('  ┌─────────────────────────────────────────────────────────────┐');
        console.log('  │  StructuralAnalysis  ← 整合以上所有模块                     │');
        console.log('  │  ├── analyze(stones) 完整结构分析                           │');
        console.log('  │  ├── stabilityScore 综合稳定性评分                          │');
        console.log('  │  └── toJSON()/loadJSON() 完整状态序列化                     │');
        console.log('  └─────────────────────────────────────────────────────────────┘');
        console.log('');
        console.log('  🎯 Bug修复验证结论:');
        console.log('   1. ✅ Bug1修复: 矢跨比降低 → 推力增大（几何相关公式正确）');
        console.log('   2. ✅ Bug2修复: 硬化时间增加 → 变形减小（独立模型工作正常）');
        console.log('   3. ✅ Bug3修复: 快照数据完整 → 可提取推力线（结构化存储）');
        console.log('');
        console.log('  📚 适用场景:');
        console.log('   • 古桥复原：精确几何-力学关联，推力随矢跨比正确变化');
        console.log('   • 施工模拟：完整的硬化-沉降模型，支持提前拆模分析');
        console.log('   • 结构教学：完整的力学数据输出，推力线、应力分布可提取');
    } else {
        console.log(`\n⚠️  存在 ${testResults.failed} 个测试失败，请检查上述明细。`);
    }
    
    console.log('\n' + '='.repeat(70) + '\n');

    return testResults.failed === 0;
}

async function runTests() {
    await verifyBug1();
    await verifyBug2();
    await verifyBug3();
    const allPassed = await printSummary();
    process.exit(allPassed ? 0 : 1);
}

runTests();
