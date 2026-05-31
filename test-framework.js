// ============================================================================
// 古桥力学框架 - 单元测试
// ============================================================================

const { BridgeGeometry, ThrustLine, MortarHardening, SettlementCalculator, StructuralAnalysis } = require('./public/bridge-mechanics.js');

console.log('\n' + '='.repeat(70));
console.log('🏛️  古桥力学框架 - 单元测试');
console.log('='.repeat(70));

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
// 测试1: BridgeGeometry - 几何参数管理
// ============================================================================
console.log('\n' + '─'.repeat(70));
console.log('📐 测试1: BridgeGeometry - 几何参数管理');
console.log('─'.repeat(70) + '\n');

const geometry = new BridgeGeometry({
    span: 20,
    riseSpanRatio: 0.25,
    stoneCount: 21,
    stoneThickness: 1.5,
    originY: 500,
    scale: 25
});

assert(geometry.span === 20, '跨度参数正确', `实际: ${geometry.span}`);
assert(geometry.riseSpanRatio === 0.25, '矢跨比参数正确', `实际: ${geometry.riseSpanRatio}`);
assert(geometry.stoneCount === 21, '石块数量正确', `实际: ${geometry.stoneCount}`);

const expectedRise = 20 * 0.25;
assertApproxEqual(geometry.rise, expectedRise, 0.001, '矢高 rise = span × riseSpanRatio');

const expectedRadius = (20 * 20 / 4 + expectedRise * expectedRise) / (2 * expectedRise);
assertApproxEqual(geometry.radius, expectedRadius, 0.001, '半径计算正确');

assert(geometry.stones.length === 21, '生成21块石头', `实际: ${geometry.stones.length}`);
assert(geometry.stones[10].isKeyStone === true, '第11块是拱心石');

geometry.stones.forEach((stone, i) => {
    assert(stone.points.length === 4, `第${i}块石头有4个顶点`);
    assert(typeof stone.centroid.x === 'number', `第${i}块石头形心x坐标有效`);
    assert(typeof stone.centroid.y === 'number', `第${i}块石头形心y坐标有效`);
});

assert(geometry.scaffolding.length > 0, '生成脚手架数据');

// 测试几何更新
geometry.update({ riseSpanRatio: 0.125 });
const newRise = 20 * 0.125;
assertApproxEqual(geometry.rise, newRise, 0.001, '更新矢跨比后矢高正确更新');

// 测试重量计算
const weightAtQuarter = geometry.getTotalWeight();
geometry.update({ riseSpanRatio: 0.25 });
const weightAtEighth = geometry.getTotalWeight();
assert(typeof weightAtQuarter === 'number' && weightAtQuarter > 0, '总重量计算有效');

// 测试JSON序列化
const geoJSON = geometry.toJSON();
assert(geoJSON.span === 20, 'JSON包含跨度');
assert(geoJSON.riseSpanRatio === 0.25, 'JSON包含矢跨比');
assert(typeof geoJSON.radius === 'number', 'JSON包含半径');

const geometry2 = new BridgeGeometry();
geometry2.loadJSON(geoJSON);
assert(geometry2.span === 20, '从JSON恢复跨度');
assert(geometry2.riseSpanRatio === 0.25, '从JSON恢复矢跨比');

// ============================================================================
// 测试2: ThrustLine - 推力线分析（几何相关）
// ============================================================================
console.log('\n\n' + '─'.repeat(70));
console.log('📐 测试2: ThrustLine - 推力线分析（几何相关）');
console.log('─'.repeat(70) + '\n');

const geometryQuarter = new BridgeGeometry({ span: 20, riseSpanRatio: 0.25, stoneCount: 21 });
const geometryEighth = new BridgeGeometry({ span: 20, riseSpanRatio: 0.125, stoneCount: 21 });

geometryQuarter.stones.forEach(s => s.isPlaced = true);
geometryEighth.stones.forEach(s => s.isPlaced = true);

const thrustLineQuarter = new ThrustLine(geometryQuarter);
const thrustLineEighth = new ThrustLine(geometryEighth);

const resultQuarter = thrustLineQuarter.calculate(geometryQuarter.stones);
const resultEighth = thrustLineEighth.calculate(geometryEighth.stones);

assert(resultQuarter !== null, '矢跨比0.25时成功计算推力线');
assert(resultEighth !== null, '矢跨比0.125时成功计算推力线');

console.log('  📊 推力计算结果:');
console.log(`     矢跨比 0.25 时水平推力: ${resultQuarter.horizontalThrust.toFixed(2)} kN`);
console.log(`     矢跨比 0.125 时水平推力: ${resultEighth.horizontalThrust.toFixed(2)} kN`);
console.log(`     推力比值 (0.125/0.25): ${(resultEighth.horizontalThrust / resultQuarter.horizontalThrust).toFixed(2)}`);

assert(resultEighth.horizontalThrust > resultQuarter.horizontalThrust, 
    '矢跨比降低时推力增大（反比关系）',
    `0.125: ${resultEighth.horizontalThrust.toFixed(2)}, 0.25: ${resultQuarter.horizontalThrust.toFixed(2)}`);

const thrustRatio = resultEighth.horizontalThrust / resultQuarter.horizontalThrust;
assert(thrustRatio > 2.5, '推力增加超过2.5倍（考虑半径增大导致重量增加）',
    `实际比值: ${thrustRatio.toFixed(2)}，理论最小值: 2.0（重量不变时）`);

assert(resultQuarter.idealLine.length > 0, '生成理想推力线');
assert(resultQuarter.actualLine.length > 0, '生成实际推力线');
assert(resultQuarter.stoneForces.length > 0, '生成石块内力');

assert(resultQuarter.idealLine[0].stoneId === 0, '推力线包含stoneId');
assert(typeof resultQuarter.idealLine[0].x === 'number', '推力线点包含x坐标');
assert(typeof resultQuarter.idealLine[0].y === 'number', '推力线点包含y坐标');

assert(typeof resultQuarter.stoneForces[0].compression === 'number', '石块内力包含压应力');
assert(typeof resultQuarter.stoneForces[0].shear === 'number', '石块内力包含剪力');

const maxCompression = thrustLineQuarter.getMaxCompression();
const minFriction = thrustLineQuarter.getMinFrictionFactor();
assert(typeof maxCompression === 'number' && maxCompression > 0, '最大压应力计算有效');
assert(typeof minFriction === 'number' && minFriction > 0, '最小摩擦系数计算有效');

// 测试推力线包含几何信息
const thrustJSON = thrustLineQuarter.toJSON();
assert(thrustJSON.geometry !== undefined, '推力线JSON包含几何数据');
assert(thrustJSON.geometry.riseSpanRatio === 0.25, '推力线JSON包含正确的矢跨比');

// 测试特定石块的推力查询
const thrustAtStone5 = thrustLineQuarter.getThrustAtStone(5);
assert(thrustAtStone5 !== null, '可查询特定石块的推力');
assert(thrustAtStone5.stoneId === 5, '查询返回正确的石块');

// 测试clear方法
const thrustLineTemp = new ThrustLine(geometryQuarter);
thrustLineTemp.calculate(geometryQuarter.stones);
thrustLineTemp.clear();
assert(thrustLineTemp.idealLine.length === 0, 'clear()清空理想推力线');
assert(thrustLineTemp.horizontalThrust === 0, 'clear()清空水平推力');

// ============================================================================
// 测试3: MortarHardening - 砂浆硬化模型
// ============================================================================
console.log('\n\n' + '─'.repeat(70));
console.log('🧱 测试3: MortarHardening - 砂浆硬化模型');
console.log('─'.repeat(70) + '\n');

const hardening = new MortarHardening({ requiredTime: 14 });

assert(hardening.requiredTime === 14, '养护时间14天');
assert(hardening.progress === 0, '初始进度为0');

const progressDay1 = hardening.update(1);
assert(hardening.isReadyForFormworkRemoval() === false, '1天未达到拆模条件');

const hardening7 = new MortarHardening({ requiredTime: 14 });
const progressDay7 = hardening7.update(7);

const hardening14 = new MortarHardening({ requiredTime: 14 });
const progressDay14 = hardening14.update(14);

console.log('  📊 硬化进度计算:');
console.log('     ┌─────────┬──────────────┐');
console.log('     │  天数   │  硬化进度    │');
console.log('     ├─────────┼──────────────┤');
console.log(`     │   1天    │   ${(progressDay1*100).toFixed(1)}%     │`);
console.log(`     │   7天    │   ${(progressDay7*100).toFixed(1)}%     │`);
console.log(`     │   14天   │   ${(progressDay14*100).toFixed(1)}%     │`);
console.log('     └─────────┴──────────────┘');

assert(progressDay1 > 0, '1天后进度>0');
assert(progressDay7 > progressDay1, '7天进度>1天进度');
assert(progressDay14 >= progressDay7, '14天进度≥7天进度');
assert(progressDay14 <= 1, '进度不超过100%');

assert(progressDay7 >= 0.7, '7天进度≥70%（指数硬化特性）', `实际: ${(progressDay7*100).toFixed(1)}%`);

assert(hardening7.isReadyForFormworkRemoval() === false, '7天未达到拆模条件（<80%）', `实际: ${(progressDay7*100).toFixed(1)}%`);
assert(hardening14.isReadyForFormworkRemoval() === true, '14天达到拆模条件（≥80%）');

const hardening2 = new MortarHardening({ requiredTime: 14 });
const deficitDay1 = hardening2.setEarlyRemoval(1);
assert(deficitDay1 > 0.5, '1天拆模硬化不足>50%', `实际: ${(deficitDay1*100).toFixed(1)}%`);
assert(hardening2.earlyRemovalDay === 1, '记录提前拆模天数');

const settlementFactor = hardening2.getAdditionalSettlementFactor(1.0);
assert(typeof settlementFactor === 'number' && settlementFactor > 0, '附加沉降因子计算有效');

const hardening3 = new MortarHardening();
hardening3.updateByProgress(0.5);
assertApproxEqual(hardening3.progress, 0.5, 0.01, '按进度更新后进度正确');

// 测试JSON序列化
const hardeningJSON = hardening.toJSON();
assert(hardeningJSON.progress === hardening.progress, 'JSON包含进度');
assert(hardeningJSON.requiredTime === 14, 'JSON包含养护时间');

const hardening4 = new MortarHardening();
hardening4.loadJSON(hardeningJSON);
assert(hardening4.progress === hardening.progress, '从JSON恢复进度');

// 测试reset
hardening4.reset();
assert(hardening4.progress === 0, 'reset()后进度为0');
assert(hardening4.currentDay === 0, 'reset()后天数为0');

// ============================================================================
// 测试4: SettlementCalculator - 沉降计算
// ============================================================================
console.log('\n\n' + '─'.repeat(70));
console.log('📏 测试4: SettlementCalculator - 沉降计算');
console.log('─'.repeat(70) + '\n');

const geometrySettle = new BridgeGeometry({ span: 20, riseSpanRatio: 0.25, stoneCount: 21 });
const settlementCalc = new SettlementCalculator(geometrySettle);

const resultSettle1 = settlementCalc.calculate({
    riseSpanRatio: 0.25,
    stoneCount: 21,
    horizontalThrust: 50000,
    hardeningDeficit: 0.5,
    centerStoneRemoved: false
});

const settleJSON1 = settlementCalc.toJSON();

assert(resultSettle1.baseSettlement > 0, '基础沉降>0');
assert(resultSettle1.hardeningSettlement > 0, '硬化附加沉降>0');
assert(resultSettle1.totalSettlement > resultSettle1.baseSettlement, '总沉降>基础沉降');

const resultSettle2 = settlementCalc.calculate({
    riseSpanRatio: 0.25,
    stoneCount: 21,
    horizontalThrust: 50000,
    hardeningDeficit: 0.2,
    centerStoneRemoved: false
});

console.log('  📊 沉降计算结果:');
console.log(`     硬化不足50%时总沉降: ${resultSettle1.totalSettlement.toFixed(2)} cm`);
console.log(`     硬化不足20%时总沉降: ${resultSettle2.totalSettlement.toFixed(2)} cm`);

assert(resultSettle1.hardeningSettlement > resultSettle2.hardeningSettlement,
    '硬化不足越严重，附加沉降越大');

assert(resultSettle1.stoneSettlements.length === 21, '每块石头都有沉降数据');
assert(resultSettle1.stoneSettlements[10].totalSettlement > resultSettle1.stoneSettlements[0].totalSettlement,
    '拱顶沉降大于拱脚沉降（变形特征）');

const maxSettle = settlementCalc.getMaxSettlement();
const diffSettle = settlementCalc.getDifferentialSettlement();
assert(maxSettle > 0, '最大沉降计算有效');
assert(diffSettle >= 0, '差异沉降计算有效');

// 测试应用到石块
geometrySettle.stones.forEach(s => s.isPlaced = true);
settlementCalc.applyToStones(geometrySettle.stones);
assert(typeof geometrySettle.stones[0].settlement === 'number', '石块基础沉降已应用');
assert(typeof geometrySettle.stones[0].additionalSettlement === 'number', '石块附加沉降已应用');

// 测试JSON序列化
assert(settleJSON1.totalSettlement === resultSettle1.totalSettlement, 'JSON包含总沉降');
assert(settleJSON1.stoneSettlements.length === 21, 'JSON包含石块沉降');

const settlementCalc2 = new SettlementCalculator(geometrySettle);
settlementCalc2.loadJSON(settleJSON1);
assert(settlementCalc2.totalSettlement === resultSettle1.totalSettlement, '从JSON恢复沉降数据');

// ============================================================================
// 测试5: StructuralAnalysis - 统一结构分析框架
// ============================================================================
console.log('\n\n' + '─'.repeat(70));
console.log('🏗️  测试5: StructuralAnalysis - 统一结构分析框架');
console.log('─'.repeat(70) + '\n');

const geometrySA = new BridgeGeometry({ span: 20, riseSpanRatio: 0.25, stoneCount: 21 });
const analysis = new StructuralAnalysis(geometrySA);

assert(analysis.geometry === geometrySA, '几何对象正确关联');
assert(analysis.thrustLine instanceof ThrustLine, '包含ThrustLine实例');
assert(analysis.mortarHardening instanceof MortarHardening, '包含MortarHardening实例');
assert(analysis.settlement instanceof SettlementCalculator, '包含SettlementCalculator实例');

geometrySA.stones.forEach(s => s.isPlaced = true);
const results = analysis.analyze(geometrySA.stones);
const initialStabilityScore = results.stabilityScore;

assert(results !== null, '结构分析成功执行');
assert(typeof results.stabilityScore === 'number', '包含稳定性评分');
assert(results.stabilityScore >= 0 && results.stabilityScore <= 100, '稳定性评分在0-100范围内');
assert(typeof results.horizontalThrust === 'number', '包含水平推力');
assert(typeof results.maxCompressiveStress === 'number', '包含最大压应力');

console.log('  📊 结构分析结果:');
console.log(`     稳定性评分: ${results.stabilityScore.toFixed(1)} 分`);
console.log(`     水平推力: ${results.horizontalThrust.toFixed(2)} kN`);
console.log(`     最大压应力: ${results.maxCompressiveStress.toFixed(2)} MPa`);
console.log(`     总沉降: ${results.totalSettlement.toFixed(2)} cm`);
console.log(`     硬化附加沉降: ${results.hardeningSettlement.toFixed(2)} cm`);

// 保存初始状态的JSON（在任何修改之前）
const analysisInitialJSON = analysis.toJSON();

// 测试getResults - 初始状态下测试
const resultsCopy = analysis.getResults();
assert(resultsCopy.stabilityScore === initialStabilityScore, 'getResults返回正确副本');
assert(resultsCopy !== results, 'getResults返回副本而非引用');

// 测试提前拆模
const deficit = analysis.setEarlyFormworkRemoval(3);
assert(deficit > 0, '提前拆模产生硬化不足');
assert(analysis.mortarHardening.earlyRemovalDay === 3, '记录拆模天数');

// 测试移除拱心石
analysis.centerStoneRemoved = true;
const resultsAfterRemoval = analysis.analyze(geometrySA.stones);
assert(resultsAfterRemoval.stabilityScore < results.stabilityScore,
    '移除拱心石后稳定性降低');

// 测试完整的分析流程 - 矢跨比变化时推力正确更新
const geometrySA2 = new BridgeGeometry({ span: 20, riseSpanRatio: 0.125, stoneCount: 21 });
const analysis2 = new StructuralAnalysis(geometrySA2);
geometrySA2.stones.forEach(s => s.isPlaced = true);
const resultsLowRatio = analysis2.analyze(geometrySA2.stones);

assert(resultsLowRatio.horizontalThrust > results.horizontalThrust,
    '矢跨比降低（0.125 vs 0.25）时推力增大',
    `0.125: ${resultsLowRatio.horizontalThrust.toFixed(2)}, 0.25: ${results.horizontalThrust.toFixed(2)}`);

// 测试完整的分析流程 - 硬化时间增加时沉降减小
analysis.mortarHardening.reset();
analysis.centerStoneRemoved = false;
analysis.updateHardeningProgress(1, true);
const resultsDay1 = analysis.analyze(geometrySA.stones);

analysis.mortarHardening.reset();
analysis.updateHardeningProgress(7, true);
const resultsDay7 = analysis.analyze(geometrySA.stones);

assert(resultsDay1.hardeningSettlement > resultsDay7.hardeningSettlement,
    '硬化时间增加（1天→7天）时沉降减小',
    `1天: ${resultsDay1.hardeningSettlement.toFixed(2)}, 7天: ${resultsDay7.hardeningSettlement.toFixed(2)}`);

// 测试JSON序列化
const analysisJSON = analysis.toJSON();
assert(analysisJSON.results !== undefined, 'JSON包含分析结果');
assert(analysisJSON.thrustLine !== undefined, 'JSON包含推力线数据');
assert(analysisJSON.mortarHardening !== undefined, 'JSON包含硬化数据');
assert(analysisJSON.settlement !== undefined, 'JSON包含沉降数据');

const analysis3 = new StructuralAnalysis(geometrySA);
analysis3.loadJSON(analysisInitialJSON);
assert(analysis3.results.stabilityScore === initialStabilityScore,
    '从JSON恢复稳定性评分');

// ============================================================================
// 测试总结
// ============================================================================
console.log('\n\n' + '='.repeat(70));
console.log('📊 框架单元测试总结');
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
    console.log('\n🎉 所有框架单元测试通过！');
    console.log('\n📝 框架特性验证:');
    console.log('   1. ✅ BridgeGeometry: 几何参数管理、石块生成、JSON序列化');
    console.log('   2. ✅ ThrustLine: 几何相关推力计算、推力线存储、内力查询');
    console.log('   3. ✅ MortarHardening: 指数硬化模型、拆模判断、硬化不足计算');
    console.log('   4. ✅ SettlementCalculator: 基础沉降、硬化附加沉降、差异沉降');
    console.log('   5. ✅ StructuralAnalysis: 统一框架整合、完整分析流程');
    console.log('\n🏛️  古桥力学框架重构完成！');
} else {
    console.log(`\n⚠️  存在 ${testResults.failed} 个测试失败，请检查上述明细。`);
}

console.log('\n' + '='.repeat(70) + '\n');

process.exit(testResults.failed === 0 ? 0 : 1);
